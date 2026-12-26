import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState, type ReactElement } from 'react';
import { Popover } from './Popover';

/** The panel's visibility each time its button got the focus. */
const seen: (string | undefined)[] = [];

function Example(): ReactElement {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={anchorRef} type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Popover open={open} anchorRef={anchorRef} onClose={() => setOpen(false)} label="Panel">
        <button
          type="button"
          onFocus={(event) =>
            seen.push(event.currentTarget.closest<HTMLElement>('[role="group"]')?.style.visibility)
          }
        >
          First
        </button>
      </Popover>
    </>
  );
}

describe('Popover', () => {
  beforeEach(() => seen.splice(0));

  it('moves the focus in only once it is visible: browsers can’t focus hidden elements', async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
    expect(seen).toEqual(['']);

    // Esc closes it and gives the focus back; it works the second time too.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Panel' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
  });
});
