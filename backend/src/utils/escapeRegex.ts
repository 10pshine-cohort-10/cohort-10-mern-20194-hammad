/** Makes user input match literally inside a RegExp ("c++ (v2)" instead of a pattern). */
export function escapeRegex(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`);
}
