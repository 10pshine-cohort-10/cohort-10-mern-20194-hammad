import sanitizeHtml from 'sanitize-html';

/** Tags that end a line of text, so "<p>a</p><p>b</p>" becomes "a\nb", not "ab". */
const LINE_BREAK_BEFORE = /<\s*(br)\b[^>]*>/gi;
/**
 * A run of closing block tags ends one line: "<li><p>a</p></li>" (how the editor writes list
 * items) gives one break, not a blank line.
 */
const LINE_BREAK_AFTER = /(?:<\s*\/\s*(?:p|h[1-6]|li|blockquote|pre|div|ul|ol)\s*>\s*)+/gi;

/**
 * sanitize-html decodes every entity while parsing and, in its text output, escapes only these
 * characters again. Undo that, since contentText is plain text, never HTML.
 */
const ESCAPED: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };

function unescapeText(text: string): string {
  return text.replace(/&(amp|lt|gt|quot);/g, (match) => ESCAPED[match] ?? match);
}

/**
 * The plain text of a note's HTML (stored as contentText) for search, previews and export.
 * Block elements become line breaks; runs of spaces and blank lines are collapsed.
 */
export function htmlToText(html: string): string {
  const withBreaks = html.replace(LINE_BREAK_BEFORE, '\n$&').replace(LINE_BREAK_AFTER, '$&\n');
  const text = unescapeText(
    sanitizeHtml(withBreaks, {
      allowedTags: [],
      allowedAttributes: {},
      nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript'],
    }),
  );
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v\u00a0]+/g, ' ').trim())
    .filter((line, index, lines) => line !== '' || (index > 0 && lines[index - 1] !== ''))
    .join('\n')
    .trim();
}
