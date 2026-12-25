import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { labelsApi } from '../../api/labels.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Label } from '../../types/models';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');

const mockedLabels = jest.mocked(labelsApi);
const work: Label = { id: 'l-work', name: 'Work' };

async function openEditor(labels: Label[] = [work]): Promise<{
  user: ReturnType<typeof userEvent.setup>;
  dialog: HTMLElement;
}> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  jest.mocked(notesApi).list.mockResolvedValue(pageOf([buildNote({ title: 'Plan', labels })]));
  mockedLabels.list.mockResolvedValue(labels);
  const user = userEvent.setup();
  renderAt('/');
  await screen.findByRole('article', { name: 'Plan' });
  await user.click(screen.getByRole('button', { name: 'Edit labels' }));
  return { user, dialog: screen.getByRole('dialog', { name: 'Edit labels' }) };
}

// These tests type a lot; slow machines (and coverage runs) need more than the default 5 s.
jest.setTimeout(15_000);

const sidebar = (): HTMLElement => screen.getByRole('navigation', { name: 'Main' });
const card = (): HTMLElement => screen.getByRole('article', { name: 'Plan' });

describe('Edit labels', () => {
  afterEach(() => jest.resetAllMocks());

  it('creates a label; the sidebar lists it', async () => {
    mockedLabels.create.mockResolvedValue({ id: 'l-ideas', name: 'Ideas' });
    const { user, dialog } = await openEditor();

    await user.type(
      within(dialog).getByRole('textbox', { name: 'New label name' }),
      ' Ideas {Enter}',
    );

    expect(mockedLabels.create).toHaveBeenCalledWith('Ideas');
    expect(await within(sidebar()).findByRole('link', { name: 'Ideas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'New label name' })).toHaveValue('');
    expect(within(dialog).getByRole('textbox', { name: 'Label name: Ideas' })).toBeInTheDocument();
  });

  it('shows the server’s message for a name that is taken', async () => {
    mockedLabels.create.mockRejectedValue(
      apiError(409, 'LABEL_EXISTS', 'You already have a label with this name'),
    );
    const { user, dialog } = await openEditor();

    await user.type(within(dialog).getByRole('textbox', { name: 'New label name' }), 'work');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'You already have a label with this name',
    );
    expect(within(dialog).getByRole('textbox', { name: 'New label name' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('renames a label on Enter; the sidebar and the note’s chip follow', async () => {
    mockedLabels.rename.mockResolvedValue({ id: 'l-work', name: 'Job' });
    const { user, dialog } = await openEditor();
    const field = within(dialog).getByRole('textbox', { name: 'Label name: Work' });

    await user.clear(field);
    await user.type(field, 'Job{Enter}');

    expect(mockedLabels.rename).toHaveBeenCalledWith('l-work', 'Job');
    expect(await within(sidebar()).findByRole('link', { name: 'Job' })).toBeInTheDocument();
    expect(within(card()).getByRole('link', { name: 'Job' })).toBeInTheDocument();
  });

  it('Esc undoes typing in a name without closing; nothing is saved', async () => {
    const { user, dialog } = await openEditor();
    const field = within(dialog).getByRole('textbox', { name: 'Label name: Work' });

    await user.type(field, 'xx');
    await user.keyboard('{Escape}');

    expect(field).toHaveValue('Work');
    expect(screen.getByRole('dialog', { name: 'Edit labels' })).toBeInTheDocument();
    await user.tab();
    expect(mockedLabels.rename).not.toHaveBeenCalled();
  });

  it('does not save an empty name', async () => {
    const { user, dialog } = await openEditor();
    const field = within(dialog).getByRole('textbox', { name: 'Label name: Work' });

    await user.clear(field);
    await user.keyboard('{Enter}');

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Give the label a name.');
    expect(mockedLabels.rename).not.toHaveBeenCalled();
  });

  it('deletes a label after asking; it leaves the sidebar and the note', async () => {
    mockedLabels.remove.mockResolvedValue(1);
    const { user, dialog } = await openEditor();

    await user.click(within(dialog).getByRole('button', { name: 'Delete label: Work' }));
    expect(within(dialog).getByText(/Delete “Work”\?/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(mockedLabels.remove).toHaveBeenCalledWith('l-work');
    await waitFor(() =>
      expect(within(sidebar()).queryByRole('link', { name: 'Work' })).not.toBeInTheDocument(),
    );
    expect(within(card()).queryByRole('list', { name: 'Labels' })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/No labels yet/)).toBeInTheDocument();
  });

  it('Cancel keeps the label; Done closes the dialog', async () => {
    const { user, dialog } = await openEditor();

    await user.click(within(dialog).getByRole('button', { name: 'Delete label: Work' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(dialog).getByRole('textbox', { name: 'Label name: Work' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Edit labels' })).not.toBeInTheDocument();
    expect(mockedLabels.remove).not.toHaveBeenCalled();
  });
});
