(() => {
  const button = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  if (!button || !links) return;
  function setOpen(open) {
    links.classList.toggle('active', open);
    button.classList.toggle('active', open);
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => setOpen(!links.classList.contains('active')));
  links.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && links.classList.contains('active')) {
      setOpen(false);
      button.focus();
    }
  });
})();
