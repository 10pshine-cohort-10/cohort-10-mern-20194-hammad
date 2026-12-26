import DOMPurify, { type Config } from 'dompurify';

// The only way note HTML reaches the page (see CLAUDE.md). The server already cleans it
// (backend/src/utils/sanitize.ts); this second pass protects against anything that slips past.

const TEXT_TAGS = [
  'p',
  'h1',
  'h2',
  'h3',
  'strong',
  'em',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'br',
];

const SAFE_URL = /^(?:https?:|mailto:)/i;

const NOTE_CONFIG: Config = {
  ALLOWED_TAGS: [...TEXT_TAGS, 'a'],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOWED_URI_REGEXP: SAFE_URL,
};

/** Previews sit inside a link to the editor, and links can't be nested, so <a> keeps only its text. */
const PREVIEW_CONFIG: Config = {
  ALLOWED_TAGS: TEXT_TAGS,
  ALLOWED_ATTR: [],
};

let hooksAdded = false;

/** Every link opens in a new tab without access to this page, like the server enforces. */
function addLinkHook(): void {
  if (hooksAdded) return;
  hooksAdded = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.nodeName !== 'A') return;
    const href = node.getAttribute('href');
    if (href && !SAFE_URL.test(href.trim())) node.removeAttribute('href');
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  });
}

/** Note HTML that is safe to put in the page with dangerouslySetInnerHTML. */
export function sanitizeHtml(html: string): string {
  addLinkHook();
  return DOMPurify.sanitize(html, NOTE_CONFIG);
}

/** Like sanitizeHtml, but links become plain text (for card previews). */
export function sanitizePreviewHtml(html: string): string {
  return DOMPurify.sanitize(html, PREVIEW_CONFIG);
}
