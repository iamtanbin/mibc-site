// Newsletter Join boxes on every page. One click on Join adds the address; there is
// no confirmation email. The build (scripts/build-site.mjs) adds this file to every page.
// The home page's bigger "Keep me updated" form calls window.mibcJoin too.
(() => {
  const valid = value => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/.test(value);

  window.mibcJoin = async (email, name) => {
    let response;
    try {
      response = await fetch('/api/newsletter/join', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, name: name || undefined }),
      });
    } catch {
      throw new Error('No connection. Check the internet and try again.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not join right now. Try again in a minute.');
    return data;
  };
  window.mibcValidEmail = valid;

  const shake = input => { input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); };

  // The footer box (#nf) and any other Join form marked data-join, with its message right after it.
  document.querySelectorAll('form#nf, form[data-join]').forEach(form => {
    const input = form.querySelector('input[type="email"]');
    const message = form.id === 'nf' ? document.getElementById('nmsg') : form.parentElement.querySelector('.msg');
    const button = form.querySelector('button[type="submit"]');
    if (!input || !message || !button) return;
    input.addEventListener('animationend', () => input.classList.remove('shake'));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const email = input.value.trim();
      message.textContent = '';
      if (!valid(email)) {
        input.setAttribute('aria-invalid', 'true');
        shake(input);
        message.textContent = 'Enter an email like name@northsouth.edu.';
        input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      button.setAttribute('aria-busy', 'true');
      button.disabled = true;
      try {
        await window.mibcJoin(email);
        message.textContent = `You're in. We'll email ${email} when registration opens.`;
        input.value = '';
      } catch (error) {
        message.textContent = error.message;
      } finally {
        button.removeAttribute('aria-busy');
        button.disabled = false;
      }
    });
  });
})();
