import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { useLocation, useNavigate, type Location, type NavigateFunction } from 'react-router';
import { App } from '../App';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { usersApi } from '../api/users.api';
import { buildNote, buildStats, demoUser, pageOf, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../api/users.api');
jest.mock('../components/editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../test-utils/mockRichTextEditor')>(
    '../test-utils/mockRichTextEditor',
  ),
);
const mockedNotes = jest.mocked(notesApi);

const groceries = buildNote({ title: 'Groceries' });
const milk = buildNote({ title: 'Milk prices' });

type Opened = {
  user: ReturnType<typeof userEvent.setup>;
  router: { location: () => Location; back: () => void };
};

/** Renders the app, and tells where it is. */
async function open(path = '/'): Promise<Opened> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  jest.mocked(usersApi).stats.mockResolvedValue(buildStats());
  mockedNotes.list.mockImplementation((_page, query = {}) => {
    const notes = [groceries, milk].filter((note) =>
      note.title.toLowerCase().includes((query.q ?? '').toLowerCase()),
    );
    return Promise.resolve(pageOf(query.color ? [] : notes));
  });
  let location: Location | undefined;
  let navigate: NavigateFunction | undefined;
  function Probe(): null {
    const [here, go] = [useLocation(), useNavigate()];
    useEffect(() => {
      location = here;
      navigate = go;
    });
    return null;
  }
  const router: Opened['router'] = {
    location: () => {
      if (!location) throw new Error('Not rendered yet');
      return location;
    },
    back: () => void navigate?.(-1),
  };
  const user = userEvent.setup();
  renderAt(
    path,
    <>
      <App />
      <Probe />
    </>,
  );
  await screen.findByRole('searchbox', { name: 'Search notes' });
  return { user, router };
}

const searchBox = (): HTMLElement => screen.getByRole('searchbox', { name: 'Search notes' });

describe('Dashboard search', () => {
  afterEach(() => jest.resetAllMocks());

  it('searches once after typing pauses, keeps it in the URL and marks matches', async () => {
    const { user, router } = await open();
    await screen.findByRole('heading', { name: 'Groceries' });
    expect(mockedNotes.list).toHaveBeenCalledTimes(1);

    await user.type(searchBox(), 'milk');
    expect(router.location().search).toBe('');

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Groceries' })).not.toBeInTheDocument(),
    );
    expect(router.location().search).toBe('?q=milk');
    expect(mockedNotes.list).toHaveBeenCalledTimes(2);
    expect(mockedNotes.list).toHaveBeenLastCalledWith(1, { q: 'milk' });
    const title = screen.getByRole('heading', { name: 'Milk prices' });
    expect(title.querySelector('mark')).toHaveTextContent('Milk');
    expect(screen.getByRole('status')).toHaveTextContent('1 note found');
  });

  it('Enter searches at once; Esc clears the box and the search', async () => {
    const { user, router } = await open();
    await user.type(searchBox(), 'milk{Enter}');
    expect(router.location().search).toBe('?q=milk');

    await user.keyboard('{Escape}');
    expect(searchBox()).toHaveValue('');
    expect(router.location().search).toBe('');
    expect(await screen.findByRole('heading', { name: 'Groceries' })).toBeInTheDocument();
  });

  it('restores the search from the URL and says when nothing matches', async () => {
    const { user, router } = await open('/?q=zzz');
    expect(searchBox()).toHaveValue('zzz');

    expect(await screen.findByRole('heading', { name: 'No results for “zzz”' })).toBeVisible();
    expect(screen.queryByText('No notes yet')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show all notes' }));
    expect(router.location().search).toBe('');
    expect(searchBox()).toHaveValue('');
    expect(await screen.findByRole('heading', { name: 'Groceries' })).toBeInTheDocument();
  });

  it('Back leaves the search in one step, and the box follows', async () => {
    const { user, router } = await open();
    await user.type(searchBox(), 'mi{Enter}');
    await user.type(searchBox(), 'lk{Enter}');
    expect(router.location().search).toBe('?q=milk');

    act(() => router.back());
    expect(router.location().search).toBe('');
    expect(searchBox()).toHaveValue('');
  });

  it('opens the dashboard when searching from another page', async () => {
    const { user, router } = await open('/profile');
    await user.type(searchBox(), 'milk{Enter}');
    expect(router.location()).toMatchObject({ pathname: '/', search: '?q=milk' });
    expect(await screen.findByRole('heading', { name: 'Milk prices' })).toBeInTheDocument();
  });

  it('keeps the search while a note is open', async () => {
    const { user, router } = await open('/?q=milk');
    await user.click(await screen.findByRole('link', { name: 'Open note: Milk prices' }));
    expect(router.location()).toMatchObject({
      pathname: `/notes/${milk.id}`,
      search: '?q=milk',
    });

    await screen.findByRole('dialog', { name: 'Edit note' });
    await user.keyboard('{Escape}');
    expect(router.location()).toMatchObject({ pathname: '/', search: '?q=milk' });
    expect(searchBox()).toHaveValue('milk');
  });
});

describe('FilterMenu', () => {
  afterEach(() => jest.resetAllMocks());

  it('filters and sorts through the URL, together with a search, and resets', async () => {
    const { user, router } = await open('/?q=milk');
    await user.click(screen.getByRole('button', { name: 'Filter and sort' }));
    const panel = screen.getByRole('group', { name: 'Filter and sort' });
    expect(within(panel).getByRole('option', { name: 'Best match' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Reset' })).toBeDisabled();

    await user.selectOptions(within(panel).getByLabelText('Type'), 'Text notes');
    await user.selectOptions(within(panel).getByLabelText('Sort by'), 'Title A to Z');
    expect(router.location().search).toBe('?q=milk&type=text&sort=title&order=asc');
    await waitFor(() =>
      expect(mockedNotes.list).toHaveBeenLastCalledWith(1, {
        q: 'milk',
        type: 'text',
        sort: 'title',
        order: 'asc',
      }),
    );
    expect(screen.getByRole('button', { name: 'Filter and sort (2 active)' })).toBeVisible();

    await user.click(within(panel).getByRole('button', { name: 'Reset' }));
    expect(router.location().search).toBe('?q=milk');
  });

  it('says when no notes match the filters', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Filter and sort' }));
    await user.selectOptions(screen.getByLabelText('Colour'), 'Red');
    expect(
      await screen.findByRole('heading', { name: 'No notes match these filters' }),
    ).toBeInTheDocument();
  });

  it('closes on Esc, returning focus, and on a click outside', async () => {
    const { user } = await open('/?sort=title');
    const button = screen.getByRole('button', { name: 'Filter and sort (1 active)' });
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Sort by')).toHaveValue('title:asc');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Filter and sort' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByRole('heading', { name: 'Notes', level: 1 }));
    expect(screen.queryByRole('group', { name: 'Filter and sort' })).not.toBeInTheDocument();
  });
});
