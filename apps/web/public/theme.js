// Applies the saved theme before first paint (no flash). Kept as a file so the CSP can forbid inline scripts.
(function () {
  try {
    var t = localStorage.getItem('recess-theme') || 'dark';
    var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (!dark) document.querySelector('meta[name=theme-color]').content = '#F3F6FB';
  } catch (e) {}
})();
