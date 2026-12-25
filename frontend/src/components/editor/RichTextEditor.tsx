import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { isAllowedLink } from '../../utils/links';
import { EditorToolbar } from './EditorToolbar';
import styles from './RichTextEditor.module.css';

export type Props = {
  /** The starting HTML. Later changes to this prop are ignored (the editor owns its content). */
  initialContent: string;
  /** Called with the HTML on every change; "" when the editor is empty. */
  onChange: (html: string) => void;
  placeholder?: string;
  /** Accessible name of the writing area. */
  label: string;
  /** Called once the editor exists, e.g. to focus it. */
  onReady?: (editor: Editor) => void;
};

/**
 * TipTap with the formatting the server accepts: H1-H3, bold, italic, underline, strike,
 * lists, quote, code block, links and undo/redo. The HTML it produces is sanitized again on
 * the server before it is stored.
 */
export function RichTextEditor({
  initialContent,
  onChange,
  placeholder = 'Start writing…',
  label,
  onReady,
}: Props): ReactElement {
  const [linkOpen, setLinkOpen] = useState(false);

  // Keep the latest callbacks without recreating the editor.
  const onChangeRef = useRef(onChange);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onChangeRef.current = onChange;
    onReadyRef.current = onReady;
  });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        // The server does not keep <hr>, so the editor doesn't offer it.
        horizontalRule: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          protocols: ['mailto'],
          isAllowedUri: (url) => isAllowedLink(url),
          HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
        },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: initialContent,
    // Only the toolbar needs to follow the selection; it subscribes with useEditorState.
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: styles.content ?? '',
      },
      // Ctrl/Cmd+K opens the link form.
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          setLinkOpen(true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: updated }) => {
      onChangeRef.current(updated.isEmpty ? '' : updated.getHTML());
    },
  });

  // After mounting, not in onCreate: focusing from there changes state (the toolbar's) before
  // it has mounted, which React warns about. In development React runs effects twice, and the
  // editor of the first run has been destroyed by then.
  useEffect(() => {
    if (editor && !editor.isDestroyed) onReadyRef.current?.(editor);
  }, [editor]);

  return (
    <div className={styles.editor}>
      <EditorToolbar editor={editor} linkOpen={linkOpen} onLinkOpenChange={setLinkOpen} />
      <EditorContent editor={editor} className={styles.surface} />
    </div>
  );
}
