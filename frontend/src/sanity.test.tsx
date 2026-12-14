import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';

// Proves the Jest toolchain works end to end: TSX via Babel, jsdom, React Testing
// Library, user-event and jest-dom matchers. Real component tests arrive from step 6.
function Counter(): ReactElement {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      Clicked {count} times
    </button>
  );
}

describe('Jest setup', () => {
  it('renders a component and responds to clicks', async () => {
    const user = userEvent.setup();
    render(<Counter />);

    const button = screen.getByRole('button');
    expect(button).toHaveTextContent('Clicked 0 times');

    await user.click(button);
    expect(button).toHaveTextContent('Clicked 1 times');
  });
});
