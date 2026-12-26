import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { Modal } from './Modal';

function Harness({ onClose = jest.fn() }: { onClose?: () => void }): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Modal
        open={open}
        title="Edit note"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
        footer={<button type="button">Save</button>}
      >
        <input aria-label="Title" />
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(
      <Modal open={false} title="Hidden" onClose={jest.fn()}>
        content
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is an accessible modal dialog labelled by its title, focusing the first control', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));

    const dialog = screen.getByRole('dialog', { name: 'Edit note' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
  });

  it('closes on Escape and returns focus to the opener', async () => {
    const onClose = jest.fn();
    render(<Harness onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);

    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('keeps Tab focus inside the dialog', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const close = screen.getByRole('button', { name: 'Close dialog' });
    const save = screen.getByRole('button', { name: 'Save' });

    await userEvent.tab(); // title input
    await userEvent.tab(); // Save (last)
    expect(save).toHaveFocus();
    await userEvent.tab(); // wraps to the first control
    expect(close).toHaveFocus();
    await userEvent.tab({ shift: true }); // wraps back to the last
    expect(save).toHaveFocus();
  });

  it('closes on a backdrop click but not on a click inside', async () => {
    const onClose = jest.fn();
    render(<Harness onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));

    await userEvent.click(screen.getByLabelText('Title'));
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = screen.getByRole('dialog').parentElement as HTMLElement;
    await userEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('passes on the keys pressed in it, but not those in a dialog opened from it', async () => {
    const onKeyDown = jest.fn();
    render(
      <Modal open onClose={jest.fn()} title="Outer" onKeyDown={onKeyDown}>
        <input aria-label="outside" />
        <Modal open onClose={jest.fn()} title="Inner">
          <input aria-label="inside" />
        </Modal>
      </Modal>,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'inside' }), 'a');
    expect(onKeyDown).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('textbox', { name: 'outside' }), 'b');
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });
});
