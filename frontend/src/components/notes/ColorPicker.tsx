import { useCallback, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import type { NoteColor } from '../../types/models';
import { COLOR_CHOICES, colorName } from '../../utils/noteColors';
import { Icon } from '../common/Icon';
import { Popover } from '../common/Popover';
import styles from './ColorPicker.module.css';

type Props = {
  value: NoteColor;
  onChange: (color: NoteColor) => void;
  /** The note's name, for the button's label. */
  noteName: string;
  buttonClassName?: string;
};

/** A palette button that opens the colour swatches, a radio group (arrow keys move). */
export function ColorPicker({ value, onChange, noteName, buttonClassName }: Props): ReactElement {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const choose = (color: NoteColor): void => {
    setOpen(false);
    buttonRef.current?.focus();
    if (color !== value) onChange(color);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const keys: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    };
    const step = keys[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const swatches = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    const index = swatches.indexOf(document.activeElement as HTMLButtonElement);
    swatches[(index + step + swatches.length) % swatches.length]?.focus();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Colour: ${noteName}`}
        title={`Colour: ${colorName(value)}`}
      >
        <Icon name="palette" size={18} />
      </button>
      <Popover open={open} anchorRef={buttonRef} onClose={close} label="Note colour">
        <div
          role="radiogroup"
          aria-label="Note colour"
          className={styles.swatches}
          tabIndex={-1}
          onKeyDown={onKeyDown}
        >
          {COLOR_CHOICES.map(({ color, name }) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={color === value}
              aria-label={name}
              title={name}
              tabIndex={color === value ? 0 : -1}
              className={styles.swatch}
              data-note-color={color}
              onClick={() => choose(color)}
            >
              {color === value && <Icon name="check" size={14} />}
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
}
