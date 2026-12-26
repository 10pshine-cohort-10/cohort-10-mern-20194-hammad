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
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  useEffect,
  useRef,
  type KeyboardEventHandler,
  type MouseEventHandler,
  type ReactElement,
  type TouchEventHandler,
} from 'react';
import type { Note, ViewMode } from '../../types/models';
import { moveId } from '../../utils/reorder';
import { Icon } from '../common/Icon';
import { NoteCard } from './NoteCard';
import { noteGridClass } from './NoteGrid';
import styles from './NoteGrid.module.css';
import sortableStyles from './SortableNoteGrid.module.css';

type CardProps = {
  basePath?: string;
  search?: string | undefined;
  highlight?: string | undefined;
  headingLevel?: 2 | 3;
};

type Props = CardProps & {
  notes: Note[];
  label: string;
  viewMode?: ViewMode;
  /** The note ids in their new order, after a drop. */
  onReorder: (orderedIds: string[]) => void;
};

const nameOf = (note: Note | undefined): string => note?.title.trim() || 'Untitled note';

/** dnd-kit's listeners, split: the mouse and touch ones go on the card, the keyboard one on the handle. */
type Listeners = {
  onMouseDown?: MouseEventHandler;
  onTouchStart?: TouchEventHandler;
  onKeyDown?: KeyboardEventHandler;
};

/** How long after a drop the click it causes may still arrive (a big re-render can delay it). */
const CLICK_AFTER_DRAG_MS = 1000;

function SortableNote({ note, ...cardProps }: CardProps & { note: Note }): ReactElement {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: note.id });
  const { onMouseDown, onTouchStart, onKeyDown } = (listeners ?? {}) as Listeners;

  return (
    <li
      ref={setNodeRef}
      className={`${styles.item} ${sortableStyles.item} ${isDragging ? sortableStyles.dragging : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
    >
      <NoteCard
        note={note}
        {...cardProps}
        dragHandle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            className={sortableStyles.handle}
            {...attributes}
            onKeyDown={onKeyDown}
            aria-label={`Move note: ${nameOf(note)}`}
            title="Drag to move"
          >
            <Icon name="grip" size={18} />
          </button>
        }
      />
    </li>
  );
}

/**
 * A note grid whose cards can be dragged into a new order: with the mouse (move 8px to start),
 * a long press on touch screens, or the keyboard (the handle, then Space, arrows and Space).
 */
export function SortableNoteGrid({
  notes,
  label,
  viewMode = 'grid',
  onReorder,
  ...cardProps
}: Props): ReactElement {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = notes.map((note) => note.id);
  const name = (id: UniqueIdentifier | undefined): string =>
    nameOf(notes.find((note) => note.id === id));
  const place = (id: UniqueIdentifier | undefined): number => ids.indexOf(String(id)) + 1;

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${name(active.id)} is at position ${place(over.id)} of ${ids.length}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${name(active.id)} dropped at position ${place(over.id)} of ${ids.length}.`
        : `${name(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };

  // The click that ends a mouse drag must not open the note. dnd-kit stops that click from
  // propagating (so React and the router never see it) but does not cancel it, and the
  // browser would then follow the card link with a full page load. This window listener is
  // added before dnd-kit's, so it runs first and cancels the click.
  const droppedAt = useRef(0);
  const markDropped = (): void => {
    droppedAt.current = Date.now();
  };
  useEffect(() => {
    const cancelClickAfterDrop = (event: globalThis.MouseEvent): void => {
      if (Date.now() - droppedAt.current < CLICK_AFTER_DRAG_MS) event.preventDefault();
      droppedAt.current = 0;
    };
    window.addEventListener('click', cancelClickAfterDrop, true);
    return () => window.removeEventListener('click', cancelClickAfterDrop, true);
  }, []);

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    markDropped();
    if (!over || active.id === over.id) return;
    onReorder(moveId(ids, String(active.id), String(over.id)));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      onDragCancel={markDropped}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move a note, press Space, use the arrow keys, then press Space to drop it or Escape to cancel.',
        },
      }}
    >
      <SortableContext
        items={ids}
        strategy={viewMode === 'list' ? verticalListSortingStrategy : rectSortingStrategy}
      >
        <ul className={noteGridClass(viewMode)} aria-label={label}>
          {notes.map((note) => (
            <SortableNote key={note.id} note={note} {...cardProps} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
