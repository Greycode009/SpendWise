// Apply the saved theme and brand colour before the first paint (no flash of the wrong colours).
(function () {
  try {
    var t = localStorage.getItem('spendwise.theme') || 'system';
    var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
    var b = localStorage.getItem('spendwise.brand');
    if (b === 'ink' || b === 'marigold' || b === 'maroon') document.documentElement.setAttribute('data-brand', b);
  } catch (e) {}
})();
