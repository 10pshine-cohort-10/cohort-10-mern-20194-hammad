import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { usersApi } from '../../api/users.api';
import { apiError, buildStats, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('../../api/users.api');
const mockedUsers = jest.mocked(usersApi);

const withPhoto = { ...demoUser, avatarUrl: 'https://cdn.test/me.png' };
const photo = new File(['x'], 'me.png', { type: 'image/png' });

async function openProfile(me = demoUser): Promise<{
  user: ReturnType<typeof userEvent.setup>;
  details: HTMLElement;
}> {
  jest.mocked(authApi).me.mockResolvedValue(me);
  jest.mocked(notesApi).list.mockResolvedValue(pageOf([]));
  mockedUsers.stats.mockResolvedValue(buildStats());
  const user = userEvent.setup({ applyAccept: false });
  renderAt('/profile');
  return { user, details: await screen.findByRole('region', { name: 'Your details' }) };
}

describe('AvatarButtons', () => {
  afterEach(() => jest.resetAllMocks());

  it('adds a photo, which shows on the profile and in the top bar', async () => {
    mockedUsers.setAvatar.mockResolvedValue(withPhoto);
    const { user, details } = await openProfile();
    const click = jest.spyOn(screen.getByTestId('avatar-file'), 'click');
    await user.click(screen.getByRole('button', { name: 'Add a photo' }));
    expect(click).toHaveBeenCalled();

    await user.upload(screen.getByTestId('avatar-file'), photo);

    expect(await screen.findByText('Photo saved')).toBeInTheDocument();
    expect(mockedUsers.setAvatar).toHaveBeenCalledWith(photo);
    expect(document.querySelectorAll(`img[src="${withPhoto.avatarUrl}"]`)).toHaveLength(2);
    expect(within(details).getByRole('button', { name: 'Change photo' })).toBeInTheDocument();
  });

  it('removes the photo and keeps the focus nearby', async () => {
    mockedUsers.removeAvatar.mockResolvedValue(demoUser);
    const { user } = await openProfile(withPhoto);
    await user.click(screen.getByRole('button', { name: 'Remove photo' }));
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Profile photo' })).toHaveFocus();
  });

  it('says when a file is no picture, or the upload fails', async () => {
    const { user } = await openProfile();
    const input = screen.getByTestId('avatar-file');
    await user.upload(input, new File(['x'], 'cv.pdf'));
    expect(await screen.findByText(/Choose a JPG/)).toBeInTheDocument();
    expect(mockedUsers.setAvatar).not.toHaveBeenCalled();

    mockedUsers.setAvatar.mockRejectedValue(apiError(503, 'UPLOADS_UNAVAILABLE', 'Not set up'));
    await user.upload(input, photo);
    expect(await screen.findByText('Could not save your photo. Not set up')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a photo' })).toBeEnabled();
  });
});
