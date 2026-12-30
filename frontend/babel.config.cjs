// Used by Jest only (Vite builds the app itself). Babel strips types for speed;
// type errors are caught by `npm run typecheck`.
module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
    '@babel/preset-typescript',
  ],
};
