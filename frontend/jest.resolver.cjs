// Jest resolver: swaps src/config.ts (which reads import.meta.env, unparseable in Jest)
// for __mocks__/config.ts. It matches only imports that resolve to src/config, never
// a library's own "./config" file, which a moduleNameMapper pattern would also catch.
const path = require('node:path');

const realConfig = path.join(__dirname, 'src', 'config');
const mockConfig = path.join(__dirname, '__mocks__', 'config.ts');

module.exports = (request, options) => {
  if (request.startsWith('.') && path.resolve(options.basedir, request) === realConfig) {
    return mockConfig;
  }
  return options.defaultResolver(request, options);
};
