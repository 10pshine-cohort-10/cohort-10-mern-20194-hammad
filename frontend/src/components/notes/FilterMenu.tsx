import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';
import { NOTE_COLORS, parseNotesQuery, withParams } from '../../utils/notesQuery';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import styles from './FilterMenu.module.css';

type Option = { value: string; label: string };

const TYPE_OPTIONS: Option[] = [
  { value: '', label: 'All types' },
  { value: 'text', label: 'Text notes' },
  { value: 'checklist', label: 'Checklists' },
];

const COLOR_OPTIONS: Option[] = [
  { value: '', label: 'All colours' },
  ...NOTE_COLORS.map((color) => ({
    value: color,
    label: color === 'default' ? 'No colour' : color[0]?.toUpperCase() + color.slice(1),
  })),
];

/** "sort:order" pairs, so one choice sets both. */
const SORT_OPTIONS: Option[] = [
  { value: 'updated:desc', label: 'Last edited' },
  { value: 'updated:asc', label: 'Oldest edit' },
  { value: 'created:desc', label: 'Newest' },
  { value: 'created:asc', label: 'Oldest' },
  { value: 'title:asc', label: 'Title A to Z' },
  { value: 'title:desc', label: 'Title Z to A' },
];

type SelectProps = {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
};

function Select({ label, value, options, onChange }: SelectProps): ReactElement {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A button with a small panel to filter and sort the notes. The choices live in the URL. */
export function FilterMenu(): ReactElement {
  const [params, setParams] = useSearchParams();
  const { q, color, type, sort, order } = parseNotesQuery(params);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      rootRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const change = (changes: Record<string, string | undefined>): void =>
    setParams(withParams(params, changes), { replace: true });

  const active = [color, type, sort].filter(Boolean).length;
  // A search without a chosen sort is ranked by how well each note matches.
  const defaultSort: Option = { value: '', label: q ? 'Best match' : 'Default (last edited)' };
  const sortValue = sort ? `${sort}:${order ?? (sort === 'title' ? 'asc' : 'desc')}` : '';

  return (
    <div className={styles.root} ref={rootRef}>
      <Button
        variant="secondary"
        icon={<Icon name="filter" size={18} />}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={active > 0 ? `Filter and sort (${active} active)` : 'Filter and sort'}
      >
        Filter{active > 0 ? ` (${active})` : ''}
      </Button>

      {open && (
        <div id={panelId} role="group" aria-label="Filter and sort" className={styles.panel}>
          <Select
            label="Type"
            value={type ?? ''}
            options={TYPE_OPTIONS}
            onChange={(value) => change({ type: value })}
          />
          <Select
            label="Colour"
            value={color ?? ''}
            options={COLOR_OPTIONS}
            onChange={(value) => change({ color: value })}
          />
          <Select
            label="Sort by"
            value={sortValue}
            options={[defaultSort, ...SORT_OPTIONS]}
            onChange={(value) => {
              const [nextSort, nextOrder] = value.split(':');
              change({ sort: nextSort, order: nextOrder });
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            disabled={active === 0}
            onClick={() =>
              change({ type: undefined, color: undefined, sort: undefined, order: undefined })
            }
          >
            Reset
          </Button>
        </div>
      )}
    </div>
  );
}
