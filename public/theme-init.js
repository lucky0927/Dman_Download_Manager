// Runs before styles and React. Keep this external to preserve script-src 'self'.
(() => {
  let mode = 'dark';
  try {
    const saved = localStorage.getItem('downloadhub_theme');
    if (['dark', 'light', 'system'].includes(saved)) mode = saved;
  } catch { /* SQLite settings remain available if local storage is restricted. */ }
  const effective = mode === 'system'
    ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : mode;
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(effective);
  root.dataset.theme = effective;
  root.style.colorScheme = effective;
  root.style.backgroundColor = effective === 'dark' ? '#111215' : '#F2F8F7';
})();
