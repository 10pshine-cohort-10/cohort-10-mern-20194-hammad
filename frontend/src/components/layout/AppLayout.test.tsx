import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import { initials } from './UserMenu';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
const mockedAuth = jest.mocked(authApi);

/** Pretends the window is phone-sized (true) or desktop-sized (false). */
function setMobile(mobile: boolean): void {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: mobile,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
}

async function openApp(): Promise<ReturnType<typeof userEvent.setup>> {
  mockedAuth.me.mockResolvedValue(demoUser);
  jest.mocked(notesApi).list.mockResolvedValue(pageOf([]));
  const user = userEvent.setup();
  renderAt('/');
  await screen.findByRole('heading', { name: 'No notes yet' });
  return user;
}

describe('AppLayout', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  afterEach(() => {
    jest.resetAllMocks();
    if (original) Object.defineProperty(window, 'matchMedia', original);
    else delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('has a skip link, the main navigation and the main region', async () => {
    setMobile(false);
    await openApp();

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toContainElement(screen.getByRole('link', { name: 'Notes' }));
    expect(screen.getByRole('link', { name: 'Notes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: /Search notes/ })).toBeDisabled();
  });

  it('collapses and expands the sidebar on desktop', async () => {
    setMobile(false);
    const user = await openApp();
    const menu = screen.getByRole('button', { name: 'Main menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    // Collapsed links still have their label, and a tooltip.
    expect(screen.getByRole('link', { name: 'Notes' })).toHaveAttribute('title', 'Notes');

    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens the sidebar as a drawer on mobile; Esc, the backdrop and a link close it', async () => {
    setMobile(true);
    const user = await openApp();
    const menu = screen.getByRole('button', { name: 'Main menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');

    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');

    await user.click(menu);
    fireEvent.click(screen.getByTestId('drawer-backdrop'));
    expect(menu).toHaveAttribute('aria-expanded', 'false');

    await user.click(menu);
    await user.click(screen.getByRole('link', { name: 'Notes' }));
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('UserMenu', () => {
  afterEach(() => jest.resetAllMocks());

  it('shows initials and opens a keyboard-friendly menu', async () => {
    const user = await openApp();
    const avatar = screen.getByRole('button', { name: 'Account menu for Ada Lovelace' });
    expect(avatar).toHaveTextContent('AL');
    expect(avatar).toHaveAttribute('aria-expanded', 'false');

    await user.click(avatar);
    const menu = screen.getByRole('menu', { name: 'Account' });
    expect(menu).toHaveTextContent('ada@example.com');
    const [profile, logout] = screen.getAllByRole('menuitem');
    expect(profile).toHaveFocus();
    expect(profile).toHaveAttribute('aria-disabled', 'true');

    await user.keyboard('{ArrowDown}');
    expect(logout).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(profile).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(logout).toHaveFocus();
    await user.keyboard('{Home}');
    expect(profile).toHaveFocus();
    await user.keyboard('{End}');
    expect(logout).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(avatar).toHaveFocus();
  });

  it('closes on a click outside', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Account menu/ }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.click(screen.getByRole('heading', { name: 'Notes', level: 1 }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('logs out back to the auth page', async () => {
    mockedAuth.logout.mockResolvedValue();
    const user = await openApp();

    await user.click(screen.getByRole('button', { name: /Account menu/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(mockedAuth.logout).toHaveBeenCalledTimes(1);
  });

  it('initials() handles one name, many names and blanks', () => {
    expect(initials('Ada')).toBe('A');
    expect(initials('  ada  king lovelace ')).toBe('AL');
    expect(initials('')).toBe('?');
  });
});
