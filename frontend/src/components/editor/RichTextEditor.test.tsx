import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Editor } from '@tiptap/react';
import { RichTextEditor } from './RichTextEditor';

/** Renders the real TipTap editor and returns its instance once created. */
async function renderEditor(initialContent = ''): Promise<{
  editor: Editor;
  onChange: jest.Mock<void, [string]>;
}> {
  const onChange = jest.fn<void, [string]>();
  let instance: Editor | null = null;
  render(
    <RichTextEditor
      initialContent={initialContent}
      onChange={onChange}
      label="Note"
      onReady={(editor) => {
        instance = editor;
      }}
    />,
  );
  await waitFor(() => expect(instance).not.toBeNull());
  return { editor: instance as unknown as Editor, onChange };
}

describe('RichTextEditor (smoke test with the real TipTap)', () => {
  it('renders a labelled, multi-line text box with the starting content', async () => {
    await renderEditor('<p>Hello <strong>world</strong></p>');

    const box = screen.getByRole('textbox', { name: 'Note' });
    expect(box).toHaveAttribute('aria-multiline', 'true');
    expect(box).toHaveAttribute('contenteditable', 'true');
    expect(box.innerHTML).toContain('<strong>world</strong>');
    expect(screen.getByRole('toolbar', { name: 'Formatting' })).toBeInTheDocument();
  });

  it('reports HTML on change, and "" when emptied', async () => {
    const { editor, onChange } = await renderEditor();

    act(() => {
      editor.commands.insertContent('Plan');
    });
    expect(onChange).toHaveBeenLastCalledWith('<p>Plan</p>');

    act(() => {
      editor.commands.clearContent(true);
    });
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('toolbar buttons apply formatting and show it with aria-pressed', async () => {
    const user = userEvent.setup();
    const { editor, onChange } = await renderEditor('<p>Make me bold</p>');
    act(() => {
      editor.commands.selectAll();
    });

    const bold = screen.getByRole('button', { name: 'Bold' });
    expect(bold).toHaveAttribute('aria-pressed', 'false');
    await user.click(bold);

    expect(bold).toHaveAttribute('aria-pressed', 'true');
    expect(onChange).toHaveBeenLastCalledWith('<p><strong>Make me bold</strong></p>');

    await user.click(screen.getByRole('button', { name: 'Heading 1' }));
    // StarterKit's trailing node keeps an empty paragraph after a final heading, so the
    // user can always click below it to keep writing.
    expect(onChange).toHaveBeenLastCalledWith('<h1><strong>Make me bold</strong></h1><p></p>');
    await user.click(screen.getByRole('button', { name: 'Bulleted list' }));
    expect(onChange.mock.lastCall?.[0]).toContain('<ul>');
  });

  it.each([
    ['Heading 2', '<h2>'],
    ['Italic', '<em>'],
    ['Underline', '<u>'],
    ['Strikethrough', '<s>'],
    ['Numbered list', '<ol>'],
    ['Quote', '<blockquote>'],
    ['Code block', '<pre>'],
  ])('the %s button formats the selection', async (name, tag) => {
    const user = userEvent.setup();
    const { editor, onChange } = await renderEditor('<p>Text</p>');
    // Select the word "Text" (positions 1-5), as a user would.
    act(() => {
      editor.commands.setTextSelection({ from: 1, to: 5 });
    });

    await user.click(screen.getByRole('button', { name }));

    expect(onChange.mock.lastCall?.[0]).toContain(tag);
    expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
  });

  it('redo puts back what undo removed', async () => {
    const user = userEvent.setup();
    const { editor, onChange } = await renderEditor();
    act(() => {
      editor.commands.insertContent('Again');
    });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(onChange).toHaveBeenLastCalledWith('<p>Again</p>');
  });

  it('undo is disabled until there is something to undo', async () => {
    const user = userEvent.setup();
    const { editor, onChange } = await renderEditor();
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toBeDisabled();

    act(() => {
      editor.commands.insertContent('Oops');
    });
    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('adds a link through the link form, adding https:// to bare addresses', async () => {
    const user = userEvent.setup();
    const { editor, onChange } = await renderEditor('<p>Inkwell</p>');
    act(() => {
      editor.commands.selectAll();
    });

    await user.click(screen.getByRole('button', { name: 'Add link' }));
    const address = screen.getByRole('textbox', { name: 'Link address' });
    expect(address).toHaveFocus();
    await user.type(address, 'inkwell.test{Enter}');

    expect(onChange.mock.lastCall?.[0]).toMatch(
      /<a target="_blank" rel="noopener noreferrer" href="https:\/\/inkwell\.test">Inkwell<\/a>/,
    );
    expect(screen.queryByRole('form', { name: 'Link' })).not.toBeInTheDocument();
  });

  it('refuses javascript: links and removes an existing link', async () => {
    const user = userEvent.setup();
    const { editor, onChange } = await renderEditor('<p><a href="https://a.test">A</a></p>');
    act(() => {
      editor.commands.setTextSelection(2);
    });

    await user.click(screen.getByRole('button', { name: 'Edit link' }));
    const address = screen.getByRole('textbox', { name: 'Link address' });
    expect(address).toHaveValue('https://a.test');

    await user.clear(address);
    await user.type(address, 'javascript:alert(1){Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a web address');
    expect(address).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenLastCalledWith('<p>A</p>');
  });

  it('inserts the address as text when nothing is selected; Esc and Cancel close the form', async () => {
    const user = userEvent.setup();
    const { onChange } = await renderEditor();

    const box = screen.getByRole('textbox', { name: 'Note' });
    fireEvent.keyDown(box, { key: 'k', ctrlKey: true });
    const address = await screen.findByRole('textbox', { name: 'Link address' });
    await user.type(address, 'mailto:ada@example.com{Enter}');
    expect(onChange.mock.lastCall?.[0]).toContain('>mailto:ada@example.com</a>');
    // The editor takes the focus back in the next frame: not while the form is open again.
    await waitFor(() => expect(box).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Edit link' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('form', { name: 'Link' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit link' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'Link' })).not.toBeInTheDocument();
  });

  it('moves between toolbar buttons with the arrow keys, Home and End', async () => {
    const user = userEvent.setup();
    await renderEditor();
    const buttons = screen.getAllByRole('button').filter((b) => !(b as HTMLButtonElement).disabled);
    const first = buttons[0]!;
    const last = buttons[buttons.length - 1]!;

    // Only one button is a Tab stop.
    expect(first).toHaveAttribute('tabindex', '0');
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(buttons[1]).toHaveFocus();
    expect(buttons[1]).toHaveAttribute('tabindex', '0');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(last).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(first).toHaveFocus();
    await user.keyboard('{End}');
    expect(last).toHaveFocus();
    await user.keyboard('{Home}');
    expect(first).toHaveFocus();
  });
});
