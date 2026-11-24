(function () {
  try {
    var storageKey = 'businessflow-theme';
    var stored = window.localStorage.getItem(storageKey);
    var theme =
      stored === 'dark' || stored === 'light'
        ? stored
        : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    var root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.colorScheme = theme;
  } catch (_error) {
    // Fallback cleanly to default light theme if storage or matchMedia is unavailable
  }
})();
