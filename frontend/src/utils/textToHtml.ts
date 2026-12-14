const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

/**
 * Plain text to the editor's HTML: each line becomes a paragraph (blank lines are kept as
 * empty paragraphs). Text is escaped, so "<b>" stays literal text.
 */
export function textToHtml(text: string): string {
  const trimmed = text.replace(/^\s*\n|\n\s*$/g, '');
  if (!trimmed.trim()) return '';
  return trimmed
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p></p>'))
    .join('');
}
