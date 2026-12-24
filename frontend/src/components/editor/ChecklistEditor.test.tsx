import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { MAX_CHECKLIST_ITEMS, type DraftItem } from '../../utils/checklist';
import { ChecklistEditor } from './ChecklistEditor';

const item = (key: string, text: string, isChecked = false): DraftItem => ({
  key,
  id: key,
  text,
  isChecked,
});

/** Renders the editor with its own state and reports every change. */
function setup(
  initial: DraftItem[],
  autoFocus = false,
): {
  user: ReturnType<typeof userEvent.setup>;
  latest: () => DraftItem[];
} {
  let current = initial;
  function Host(): ReactElement {
    const [items, setItems] = useState(initial);
    return (
      <ChecklistEditor
        items={items}
        onChange={(next) => {
          current = next;
          setItems(next);
        }}
        autoFocus={autoFocus}
      />
    );
  }
  render(<Host />);
  return { user: userEvent.setup(), latest: () => current };
}

const openList = (): HTMLElement => screen.getByRole('list', { name: 'Checklist items' });
const texts = (list: HTMLElement): string[] =>
  within(list)
    .getAllByRole('textbox', { name: 'List item' })
    .map((input) => (input as HTMLInputElement).value);

describe('ChecklistEditor', () => {
  it('shows unticked items, then a folding group of completed ones', async () => {
    const { user } = setup([item('a', 'Milk'), item('b', 'Eggs', true), item('c', 'Tea')]);

    expect(texts(openList())).toEqual(['Milk', 'Tea']);
    const toggle = screen.getByRole('button', { name: '1 completed item' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(texts(screen.getByRole('list', { name: 'Completed items' }))).toEqual(['Eggs']);

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Completed items' })).not.toBeInTheDocument();
  });

  it('typing in "List item" adds an item and keeps typing in it', async () => {
    const { user, latest } = setup([], true);
    const fresh = screen.getByRole('textbox', { name: 'New list item' });
    expect(fresh).toHaveFocus();

    await user.type(fresh, 'Bread');

    expect(latest().map((i) => i.text)).toEqual(['Bread']);
    expect(within(openList()).getByRole('textbox', { name: 'List item' })).toHaveFocus();
  });

  it('Enter adds an item below; Backspace in an empty item deletes it', async () => {
    const { user, latest } = setup([item('a', 'Milk'), item('b', 'Tea')]);
    const [milk] = within(openList()).getAllByRole('textbox', { name: 'List item' });

    await user.click(milk!);
    await user.keyboard('{Enter}');
    expect(texts(openList())).toEqual(['Milk', '', 'Tea']);
    expect(within(openList()).getAllByRole('textbox', { name: 'List item' })[1]).toHaveFocus();

    await user.keyboard('Jam');
    expect(latest().map((i) => i.text)).toEqual(['Milk', 'Jam', 'Tea']);

    await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}');
    expect(texts(openList())).toEqual(['Milk', 'Tea']);
    expect(within(openList()).getAllByRole('textbox', { name: 'List item' })[0]).toHaveFocus();
  });

  it('arrow keys move between items and the "List item" box', async () => {
    const { user } = setup([item('a', 'Milk'), item('b', 'Tea')]);
    const [milk, tea] = within(openList()).getAllByRole('textbox', { name: 'List item' });

    await user.click(milk!);
    await user.keyboard('{ArrowDown}');
    expect(tea).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('textbox', { name: 'New list item' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(tea).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(milk).toHaveFocus();
  });

  it('ticking moves an item to Completed and keeps focus on its box', async () => {
    const { user, latest } = setup([item('a', 'Milk'), item('b', 'Tea')]);

    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Milk' }));

    expect(latest().find((i) => i.key === 'a')?.isChecked).toBe(true);
    expect(texts(openList())).toEqual(['Tea']);
    expect(screen.getByRole('checkbox', { name: 'Mark not done: Milk' })).toHaveFocus();

    // With Completed folded away, focus goes to its toggle instead.
    await user.click(screen.getByRole('button', { name: '1 completed item' }));
    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Tea' }));
    expect(screen.getByRole('button', { name: '2 completed items' })).toHaveFocus();
  });

  it('deletes an item with its button and focuses the one above', async () => {
    const { user, latest } = setup([item('a', 'Milk'), item('b', 'Tea')]);

    await user.click(screen.getByRole('button', { name: 'Delete item: Tea' }));

    expect(latest().map((i) => i.text)).toEqual(['Milk']);
    expect(within(openList()).getByRole('textbox', { name: 'List item' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Delete item: Milk' }));
    expect(screen.getByRole('textbox', { name: 'New list item' })).toHaveFocus();
  });

  it('reorders unticked items with the keyboard, keeping completed ones after them', async () => {
    const { user, latest } = setup([item('a', 'Milk'), item('b', 'Eggs', true), item('c', 'Tea')]);

    screen.getByRole('button', { name: 'Move item: Tea' }).focus();
    await user.keyboard('[Space]');
    await user.keyboard('[ArrowUp]');
    await user.keyboard('[Space]');

    expect(latest().map((i) => i.text)).toEqual(['Tea', 'Milk', 'Eggs']);
  });

  it('stops adding at the item limit', () => {
    const full = Array.from({ length: MAX_CHECKLIST_ITEMS }, (_, i) => item(`k${i}`, `x${i}`));
    setup(full);
    expect(screen.queryByRole('textbox', { name: 'New list item' })).not.toBeInTheDocument();
    expect(screen.getByText(`A checklist can have ${MAX_CHECKLIST_ITEMS} items.`)).toBeVisible();
  });
});
