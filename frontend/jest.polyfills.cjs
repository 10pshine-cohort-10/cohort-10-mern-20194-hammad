// Runs before each test file's environment is used. jsdom doesn't provide
// TextEncoder/TextDecoder, which react-router needs; Node's implementations are identical.
const { TextDecoder, TextEncoder } = require('node:util');

Object.assign(globalThis, { TextEncoder, TextDecoder });

// jsdom does no layout, so Range has no geometry. ProseMirror (TipTap) asks for it when it
// scrolls the cursor into view; empty rectangles are enough for tests.
if (typeof Range !== 'undefined' && !Range.prototype.getClientRects) {
  const emptyRect = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON() {},
  });
  Range.prototype.getBoundingClientRect = emptyRect;
  Range.prototype.getClientRects = () => {
    const list = [];
    list.item = () => null;
    return list;
  };
}
