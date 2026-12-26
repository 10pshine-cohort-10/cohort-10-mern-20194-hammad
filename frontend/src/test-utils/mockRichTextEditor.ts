import type { Editor } from '@tiptap/react';
import type { ReactElement } from 'react';
import type { Props } from '../components/editor/RichTextEditor';

/**
 * A stand-in for the TipTap editor in page and modal tests: a plain textarea that reports its
 * value as the HTML. Use it with
 *   jest.mock('…/components/editor/RichTextEditor', () =>
 *     jest.requireActual('…/test-utils/mockRichTextEditor'));
 */
export function RichTextEditor({ initialContent, onChange, label, onReady }: Props): ReactElement {
  const { createElement, useEffect, useRef } = jest.requireActual<typeof import('react')>('react');
  const area = useRef<HTMLTextAreaElement>(null);
  const latestRef = useRef({ onChange, onReady });
  useEffect(() => {
    latestRef.current = { onChange, onReady };
  });
  // Only the commands the app uses.
  useEffect(() => {
    const commands = {
      focus: () => true,
      setContent: (html: string) => {
        if (area.current) area.current.value = html;
        latestRef.current.onChange(html);
        return true;
      },
    };
    latestRef.current.onReady?.({ commands } as unknown as Editor);
  }, []);
  return createElement('textarea', {
    ref: area,
    'aria-label': label,
    defaultValue: initialContent,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  });
}
