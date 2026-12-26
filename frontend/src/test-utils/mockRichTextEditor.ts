import type { ReactElement } from 'react';
import type { Props } from '../components/editor/RichTextEditor';

/**
 * A stand-in for the TipTap editor in page and modal tests: a plain textarea that reports its
 * value as the HTML. Use it with
 *   jest.mock('…/components/editor/RichTextEditor', () =>
 *     jest.requireActual('…/test-utils/mockRichTextEditor'));
 */
export function RichTextEditor({ initialContent, onChange, label }: Props): ReactElement {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return createElement('textarea', {
    'aria-label': label,
    defaultValue: initialContent,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  });
}
