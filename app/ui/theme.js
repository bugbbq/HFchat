// Runs before the page is drawn, so the light look does not flash dark first.
try { if (JSON.parse(localStorage.getItem('settings'))?.look === 'light') document.documentElement.dataset.theme = 'light'; } catch { /* first run */ }
