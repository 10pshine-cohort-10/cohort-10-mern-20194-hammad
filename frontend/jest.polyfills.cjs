// Runs before each test file's environment is used. jsdom doesn't provide
// TextEncoder/TextDecoder, which react-router needs; Node's implementations are identical.
const { TextDecoder, TextEncoder } = require('node:util');

Object.assign(globalThis, { TextEncoder, TextDecoder });
