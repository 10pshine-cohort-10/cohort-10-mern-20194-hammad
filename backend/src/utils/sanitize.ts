import sanitizeHtml from 'sanitize-html';

/**
 * Everything the rich-text editor can produce, and nothing else. Scripts, event handlers
 * (onerror, onclick...), styles, iframes and images are dropped, so a note can never run code
 * in another browser, even if a client skips the editor and posts raw HTML.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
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
    'a',
  ],
  allowedAttributes: { a: ['href', 'target', 'rel'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  // Remove script/style bodies entirely instead of keeping their text.
  nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'iframe', 'object'],
  transformTags: {
    // Every link opens in a new tab without giving the new page access to this one.
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...(attribs.href ? { href: attribs.href } : {}),
        target: '_blank',
        rel: 'noopener noreferrer',
      },
    }),
  },
};

/** Cleans editor HTML before it is stored. */
export function sanitizeNoteHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS).trim();
}
