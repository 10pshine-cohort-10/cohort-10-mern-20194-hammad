import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../App';

describe('NotFoundPage', () => {
  it('is shown for an unknown route, with a link back home', () => {
    render(
      <MemoryRouter initialEntries={['/no/such/page']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /doesn’t exist/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my notes' })).toHaveAttribute('href', '/');
  });

  it('is not shown for a known route', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('heading', { name: /doesn’t exist/ })).not.toBeInTheDocument();
  });
});
