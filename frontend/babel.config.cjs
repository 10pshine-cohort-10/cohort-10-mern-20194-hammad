// Used by Jest only (Vite builds the app itself). Babel strips types for speed;
// type errors are caught by `npm run typecheck`.

/**
 * react-router 8 reads import.meta (e.g. `import.meta.hot`), which CommonJS can't express.
 * In tests, every `import.meta` becomes an empty object, so those reads are just undefined.
 * Our own code never reads import.meta outside src/config.ts, which Jest swaps out anyway.
 */
function importMetaToEmptyObject({ types: t }) {
  return {
    visitor: {
      MetaProperty(path) {
        if (path.node.meta.name === 'import' && path.node.property.name === 'meta') {
          path.replaceWith(t.objectExpression([]));
        }
      },
    },
  };
}

module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
    '@babel/preset-typescript',
  ],
  plugins: [importMetaToEmptyObject],
};
