// Sets the theme before the first paint, so a dark page never flashes white. index.html loads
// it ahead of the app; ThemeContext takes over from there. The key is PREFERENCES_KEY in
// src/utils/storage.ts.
(function () {
  let theme;
  try {
    theme = JSON.parse(localStorage.getItem('inkwell.preferences')).theme;
  } catch {
    // Nothing stored, or storage is blocked: follow the system.
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = theme;
})();
