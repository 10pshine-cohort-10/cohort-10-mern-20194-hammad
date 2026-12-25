import TurndownService from 'turndown';

const converter = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
});

converter.addRule('strikethrough', { filter: ['s'], replacement: (text) => `~~${text}~~` });
// Markdown has no underline; most readers show this tag.
converter.addRule('underline', { filter: ['u'], replacement: (text) => `<u>${text}</u>` });
// The editor puts a paragraph in every list item; without this each would get a blank line.
converter.addRule('listItemText', {
  filter: (node) =>
    node.nodeName === 'P' &&
    node.parentNode?.nodeName === 'LI' &&
    node.nextElementSibling?.nodeName !== 'P',
  // A line break at the end of an item would make Turndown add the blank line after all.
  replacement: (text, node) => `\n${text}${node.nextSibling ? '\n' : ''}`,
});

const escapeSyntax = converter.escape.bind(converter);
// Turndown leaves "<" alone, so a note that says "<b>" would come out as a tag.
converter.escape = (text) => escapeSyntax(text).replace(/</g, '\\<');

/** Plain text that shows as written in Markdown ("1. *x*" doesn't become a list). */
export function escapeMarkdown(text: string): string {
  return converter.escape(text);
}

/** A note's sanitized HTML as Markdown. */
export function htmlToMarkdown(html: string): string {
  return converter.turndown(html);
}
