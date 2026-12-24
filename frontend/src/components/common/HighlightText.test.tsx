import { render } from '@testing-library/react';
import { HighlightText, splitMatches } from './HighlightText';

describe('HighlightText', () => {
  it('marks every match, ignoring case and keeping the text', () => {
    const { container } = render(<HighlightText text="Milk and oat milk" query="milk" />);
    expect(container).toHaveTextContent('Milk and oat milk');
    expect([...container.querySelectorAll('mark')].map((m) => m.textContent)).toEqual([
      'Milk',
      'milk',
    ]);
  });

  it('marks nothing without a query', () => {
    const { container } = render(<HighlightText text="Milk" />);
    expect(container.querySelector('mark')).toBeNull();
    expect(splitMatches('Milk', ' " ')).toEqual(['Milk']);
  });

  it('marks each word, longest first, and takes special characters literally', () => {
    expect(splitMatches('My notebook', 'note notebook')).toEqual(['My ', 'notebook', '']);
    expect(splitMatches('C++ (v2).', '(v2) c++')).toEqual(['', 'C++', ' ', '(v2)', '.']);
    expect(splitMatches('anything', '.*')).toEqual(['anything']);
  });
});
