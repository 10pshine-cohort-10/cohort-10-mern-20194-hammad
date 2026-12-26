import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import {
  MAX_CHECKLIST_ITEMS,
  newItemKey,
  splitChecklist,
  type DraftItem,
} from '../../utils/checklist';
import { moveId } from '../../utils/reorder';
import { Icon } from '../common/Icon';
import styles from './ChecklistEditor.module.css';
import { ChecklistRow, itemName } from './ChecklistRow';

type Props = {
  items: DraftItem[];
  onChange: (items: DraftItem[]) => void;
  /** Focus "List item" when shown (when opening a note, or after showing checkboxes). */
  autoFocus?: boolean;
};

type RowProps = Omit<Parameters<typeof ChecklistRow>[0], 'handle'>;

function SortableRow(props: RowProps): ReactElement {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } =
    useSortable({ id: props.item.key });
  return (
    <li
      ref={setNodeRef}
      data-key={props.item.key}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <ChecklistRow
        {...props}
        handle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            className={styles.handle}
            {...attributes}
            {...listeners}
            aria-label={`Move item: ${itemName(props.item)}`}
            title="Drag to move"
          >
            <Icon name="grip" size={16} />
          </button>
        }
      />
    </li>
  );
}

type FocusRequest = { key: string; role: 'text' | 'check' } | 'new' | 'completed';

/**
 * The items of a checklist note. Enter adds an item below, Backspace in an empty item deletes
 * it, ticked items move to a "Completed" group that can be folded away, and unticked items can
 * be dragged (or moved with the keyboard: the handle, Space, arrows, Space) into a new order.
 */
export function ChecklistEditor({ items, onChange, autoFocus = false }: Props): ReactElement {
  const [showDone, setShowDone] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const newItemRef = useRef<HTMLInputElement>(null);
  const completedRef = useRef<HTMLButtonElement>(null);
  const focusRequest = useRef<FocusRequest | null>(null);
  const { open, done } = splitChecklist(items);
  const full = items.length >= MAX_CHECKLIST_ITEMS;

  /** Moves focus where the last change asked for it. */
  const applyFocus = (): void => {
    const request = focusRequest.current;
    if (!request) return;
    focusRequest.current = null;
    if (request === 'new') {
      newItemRef.current?.focus();
    } else if (request === 'completed') {
      completedRef.current?.focus();
    } else {
      const row = rootRef.current?.querySelector(`[data-key="${request.key}"]`);
      const target = row?.querySelector<HTMLInputElement>(`[data-role="${request.role}"]`);
      target?.focus();
      if (target?.type === 'text')
        target.setSelectionRange(target.value.length, target.value.length);
    }
  };

  // After a change re-renders the list.
  useEffect(applyFocus);

  /** Focus another item now (nothing changes, so there is no render to wait for). */
  const focusNow = (request: FocusRequest): void => {
    focusRequest.current = request;
    applyFocus();
  };

  useEffect(() => {
    if (autoFocus) newItemRef.current?.focus();
    // Only when the checklist first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (next: DraftItem[], focus?: FocusRequest): void => {
    focusRequest.current = focus ?? null;
    onChange(next);
  };

  const update = (key: string, patch: Partial<DraftItem>): void =>
    change(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const insertAfter = (key: string): void => {
    if (full) return;
    const index = items.findIndex((item) => item.key === key);
    const added: DraftItem = { key: newItemKey(), text: '', isChecked: false };
    change([...items.slice(0, index + 1), added, ...items.slice(index + 1)], {
      key: added.key,
      role: 'text',
    });
  };

  /** Deletes an item and focuses its neighbour in the same group (the one above first). */
  const remove = (key: string): void => {
    const group = open.some((item) => item.key === key) ? open : done;
    const index = group.findIndex((item) => item.key === key);
    const neighbour = group[index - 1] ?? group[index + 1];
    change(
      items.filter((item) => item.key !== key),
      neighbour ? { key: neighbour.key, role: 'text' } : 'new',
    );
  };

  const toggle = (item: DraftItem): void => {
    const isChecked = !item.isChecked;
    // A ticked item lands in the Completed group: follow it there, unless that is folded away.
    const focus: FocusRequest =
      isChecked && !showDone ? 'completed' : { key: item.key, role: 'check' };
    update(item.key, { isChecked });
    focusRequest.current = focus;
  };

  const moveFocus = (key: string, direction: -1 | 1): void => {
    const index = open.findIndex((item) => item.key === key);
    const target = open[index + direction];
    if (target) focusNow({ key: target.key, role: 'text' });
    else if (direction === 1) focusNow('new');
  };

  const addItem = (text: string): void => {
    if (full || text === '') return;
    const added: DraftItem = { key: newItemKey(), text, isChecked: false };
    change([...items, added], { key: added.key, role: 'text' });
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const openKeys = open.map((item) => item.key);
  const name = (id: UniqueIdentifier | undefined): string =>
    itemName(open.find((item) => item.key === id) ?? { text: '' });
  const place = (id: UniqueIdentifier | undefined): number => openKeys.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${name(active.id)} is at position ${place(over.id)} of ${openKeys.length}.`
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${name(active.id)} dropped at position ${place(over.id)} of ${openKeys.length}.`
        : `${name(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };
  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (!over || active.id === over.id) return;
    const order = moveId(openKeys, String(active.id), String(over.id));
    const byKey = new Map(open.map((item) => [item.key, item]));
    change([...order.flatMap((key) => byKey.get(key) ?? []), ...done]);
  };

  const rowProps = (item: DraftItem): RowProps => ({
    item,
    onText: (text) => update(item.key, { text }),
    onToggle: () => toggle(item),
    onRemove: () => remove(item.key),
    onBackspaceEmpty: () => remove(item.key),
  });

  return (
    <div className={styles.checklist} ref={rootRef}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              'To move an item, press Space, use the arrow keys, then press Space to drop it or Escape to cancel.',
          },
        }}
      >
        <SortableContext items={openKeys} strategy={verticalListSortingStrategy}>
          <ul className={styles.list} aria-label="Checklist items">
            {open.map((item) => (
              <SortableRow
                key={item.key}
                {...rowProps(item)}
                onEnter={() => insertAfter(item.key)}
                onArrow={(direction) => moveFocus(item.key, direction)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      {full ? (
        <p className={styles.limit}>A checklist can have {MAX_CHECKLIST_ITEMS} items.</p>
      ) : (
        <div className={styles.newItem}>
          <Icon name="plus" size={16} />
          <input
            ref={newItemRef}
            className={styles.text}
            value=""
            onChange={(event) => addItem(event.target.value)}
            onKeyDown={(event) => {
              const last = open[open.length - 1];
              if (event.key === 'ArrowUp' && last) {
                event.preventDefault();
                focusNow({ key: last.key, role: 'text' });
              }
            }}
            placeholder="List item"
            aria-label="New list item"
            data-autofocus={autoFocus || undefined}
          />
        </div>
      )}

      {done.length > 0 && (
        <div className={styles.completed}>
          <button
            ref={completedRef}
            type="button"
            className={styles.completedToggle}
            aria-expanded={showDone}
            onClick={() => setShowDone((shown) => !shown)}
          >
            <Icon name={showDone ? 'chevronDown' : 'chevronRight'} size={16} />
            {done.length} completed {done.length === 1 ? 'item' : 'items'}
          </button>
          {showDone && (
            <ul className={styles.list} aria-label="Completed items">
              {done.map((item) => (
                <li key={item.key} data-key={item.key}>
                  <ChecklistRow {...rowProps(item)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
