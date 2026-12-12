(() => {
  const header = document.querySelector('nav.nav');
  const button = header?.querySelector('.nav-toggle');
  const links = header?.querySelector('.nav-links');
  if (!button || !links) return;

  // The original HTML links remain usable as a fallback before enhancement.
  const items = [
    ['Home', '/'], ['Laws', '/laws'], ['Routes', '/routes'],
    ['Planner', '/planner'], ['Shops', '/shops'], ['Guides', '/guides'],
    ['Calculator', '/calculator'],
    ['Join Facebook', 'https://www.facebook.com/groups/573295111141320/']
  ];
  const path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/$/, '') || '/';
  const section = path === '/article-ebike-laws-guide' ? '/laws' :
    path.startsWith('/article-') ? '/guides' : path;
  header.setAttribute('aria-label', 'Main');
  links.replaceChildren(...items.map(([label, href]) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (href === section) {
      a.classList.add('active');
      if (href === path) a.setAttribute('aria-current', 'page');
    }
    if (href.startsWith('https://')) {
      a.className = 'nav-cta';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    return a;
  }));
  // Keep the toggle before the menu in keyboard order.
  links.before(button);
  const compact = matchMedia('(max-width: 1024px)');
  function setOpen(open) {
    links.classList.toggle('active', open);
    button.classList.toggle('active', open);
    button.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('menu-open', open);
    if (open) links.scrollTop = 0;
  }
  button.addEventListener('click', () => setOpen(!links.classList.contains('active')));
  links.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  compact.addEventListener('change', () => setOpen(false));
  window.addEventListener('pageshow', () => setOpen(false));
  document.addEventListener('keydown', e => {
    if (!links.classList.contains('active')) return;
    if (e.key === 'Escape') {
      setOpen(false);
      button.focus();
    } else if (e.key === 'Tab') {
      const last = links.lastElementChild;
      if (e.shiftKey && document.activeElement === button) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        button.focus();
      }
    }
  });
})();
