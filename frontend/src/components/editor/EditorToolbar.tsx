import { useEditorState, type Editor } from '@tiptap/react';
import { useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { Icon, type IconName } from '../common/Icon';
import { LinkForm } from './LinkForm';
import styles from './EditorToolbar.module.css';

/** What the toolbar shows as pressed or available for the current selection. */
interface ToolbarState {
  h1: boolean;
  h2: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  bulletList: boolean;
  orderedList: boolean;
  blockquote: boolean;
  codeBlock: boolean;
  link: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

interface Tool {
  key: keyof ToolbarState;
  label: string;
  /** Shown in the tooltip; the editor already handles these keys. */
  shortcut?: string;
  content: ReactNode;
  run: (editor: Editor) => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

const icon = (name: IconName): ReactNode => <Icon name={name} size={18} />;

const TOOLS: Tool[] = [
  {
    key: 'h1',
    label: 'Heading 1',
    shortcut: `${MOD}+Alt+1`,
    content: 'H1',
    run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    key: 'h2',
    label: 'Heading 2',
    shortcut: `${MOD}+Alt+2`,
    content: 'H2',
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    key: 'bold',
    label: 'Bold',
    shortcut: `${MOD}+B`,
    content: <b>B</b>,
    run: (e) => e.chain().focus().toggleBold().run(),
  },
  {
    key: 'italic',
    label: 'Italic',
    shortcut: `${MOD}+I`,
    content: <i>I</i>,
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    key: 'underline',
    label: 'Underline',
    shortcut: `${MOD}+U`,
    content: <u>U</u>,
    run: (e) => e.chain().focus().toggleUnderline().run(),
  },
  {
    key: 'strike',
    label: 'Strikethrough',
    shortcut: `${MOD}+Shift+S`,
    content: <s>S</s>,
    run: (e) => e.chain().focus().toggleStrike().run(),
  },
  {
    key: 'bulletList',
    label: 'Bulleted list',
    shortcut: `${MOD}+Shift+8`,
    content: icon('bulletList'),
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    key: 'orderedList',
    label: 'Numbered list',
    shortcut: `${MOD}+Shift+7`,
    content: icon('orderedList'),
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    key: 'blockquote',
    label: 'Quote',
    shortcut: `${MOD}+Shift+B`,
    content: icon('quote'),
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  {
    key: 'codeBlock',
    label: 'Code block',
    shortcut: `${MOD}+Alt+C`,
    content: icon('codeBlock'),
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
  },
];

const HISTORY: Tool[] = [
  {
    key: 'canUndo',
    label: 'Undo',
    shortcut: `${MOD}+Z`,
    content: icon('undo'),
    run: (e) => e.chain().focus().undo().run(),
  },
  {
    key: 'canRedo',
    label: 'Redo',
    shortcut: `${MOD}+Shift+Z`,
    content: icon('redo'),
    run: (e) => e.chain().focus().redo().run(),
  },
];

const EMPTY_STATE: ToolbarState = {
  h1: false,
  h2: false,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  bulletList: false,
  orderedList: false,
  blockquote: false,
  codeBlock: false,
  link: false,
  canUndo: false,
  canRedo: false,
};

type Props = {
  editor: Editor | null;
  /** Whether the link row is showing (the editor opens it on Ctrl/Cmd+K too). */
  linkOpen: boolean;
  onLinkOpenChange: (open: boolean) => void;
};

/** The formatting buttons, as one WAI-ARIA toolbar: Tab enters it, arrow keys move inside. */
export function EditorToolbar({ editor, linkOpen, onLinkOpenChange }: Props): ReactElement {
  const [focusIndex, setFocusIndex] = useState(0);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const state =
    useEditorState({
      editor,
      selector: ({ editor: e }): ToolbarState =>
        e
          ? {
              h1: e.isActive('heading', { level: 1 }),
              h2: e.isActive('heading', { level: 2 }),
              bold: e.isActive('bold'),
              italic: e.isActive('italic'),
              underline: e.isActive('underline'),
              strike: e.isActive('strike'),
              bulletList: e.isActive('bulletList'),
              orderedList: e.isActive('orderedList'),
              blockquote: e.isActive('blockquote'),
              codeBlock: e.isActive('codeBlock'),
              link: e.isActive('link'),
              canUndo: e.can().undo(),
              canRedo: e.can().redo(),
            }
          : EMPTY_STATE,
    }) ?? EMPTY_STATE;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [],
    );
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const last = buttons.length - 1;
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : event.key === 'ArrowRight'
            ? current >= last
              ? 0
              : current + 1
            : current <= 0
              ? last
              : current - 1;
    event.preventDefault();
    buttons[next]?.focus();
  };

  let index = -1;
  const button = (tool: Tool, pressed: boolean | undefined, disabled = false): ReactElement => {
    index += 1;
    const myIndex = index;
    return (
      <button
        key={tool.key}
        type="button"
        className={styles.button}
        aria-label={tool.label}
        aria-pressed={pressed}
        title={tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label}
        disabled={!editor || disabled}
        tabIndex={myIndex === focusIndex ? 0 : -1}
        onFocus={() => setFocusIndex(myIndex)}
        // Keep the editor's selection when a button is clicked.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor && tool.run(editor)}
      >
        {tool.content}
      </button>
    );
  };

  const linkTool: Tool = {
    key: 'link',
    label: state.link ? 'Edit link' : 'Add link',
    shortcut: `${MOD}+K`,
    content: icon('link'),
    run: () => onLinkOpenChange(!linkOpen),
  };

  return (
    <div className={styles.wrapper}>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Formatting"
        className={styles.toolbar}
        onKeyDown={onKeyDown}
      >
        {TOOLS.map((tool) => button(tool, state[tool.key]))}
        {button(linkTool, state.link)}
        <span className={styles.separator} aria-hidden="true" />
        {HISTORY.map((tool) => button(tool, undefined, !state[tool.key]))}
      </div>
      {linkOpen && editor && <LinkForm editor={editor} onClose={() => onLinkOpenChange(false)} />}
    </div>
  );
}
