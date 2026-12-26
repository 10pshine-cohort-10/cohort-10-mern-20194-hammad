import { fireEvent, render, screen } from '@testing-library/react';
import { Avatar } from './Avatar';

describe('Avatar', () => {
  it('shows the picture, and the initials without one or when it can’t be loaded', () => {
    const { container, rerender } = render(<Avatar user={{ name: 'Ada B', avatarUrl: null }} />);
    expect(screen.getByText('AB')).toBeInTheDocument();

    rerender(<Avatar user={{ name: 'Ada B', avatarUrl: 'https://cdn.test/1.png' }} />);
    const picture = container.querySelector('img');
    expect(picture).toHaveAttribute('src', 'https://cdn.test/1.png');
    expect(screen.queryByText('AB')).not.toBeInTheDocument();

    if (picture) fireEvent.error(picture);
    expect(screen.getByText('AB')).toBeInTheDocument();
    rerender(<Avatar user={{ name: 'Ada B', avatarUrl: 'https://cdn.test/2.png' }} />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/2.png');
  });

  it('works without a user', () => {
    const { container } = render(<Avatar user={null} />);
    expect(container.querySelector('img')).toBeNull();
  });
});
