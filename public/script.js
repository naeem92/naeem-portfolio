(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  $('#year').textContent = new Date().getFullYear();

  /* Nav: scrolled state, progress bar, mobile menu */
  const nav = $('.nav');
  const bar = $('.progress');
  const toggle = $('#navToggle');
  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle('is-scrolled', y > 10);
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open);
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  toggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  $$('#navLinks a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', (e) => e.key === 'Escape' && setMenu(false));

  /* Back to top (logo + footer arrow): scroll in JS so repeat clicks work in every browser and "#top" stays out of the URL */
  $$('a[href="#top"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    setMenu(false);
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    history.replaceState(null, '', location.pathname + location.search);
  }));

  /* Active nav link by section in view */
  const links = new Map($$('#navLinks a[href^="#"]').map((a) => [a.getAttribute('href').slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      links.forEach((a) => a.classList.remove('is-active'));
      links.get(e.target.id)?.classList.add('is-active');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* Reveal on scroll with sibling stagger */
  const reveal = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
      const delay = reduced ? 0 : Math.min(sibs.indexOf(el), 5) * 80;
      el.style.transitionDelay = `${delay}ms`;
      el.classList.add('is-in');
      setTimeout(() => { el.style.transitionDelay = ''; }, delay + 900); // so hover effects aren't delayed
      reveal.unobserve(el);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach((el) => reveal.observe(el));

  /* Count-up stats */
  const counter = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const end = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
      counter.unobserve(el);
      if (reduced) return;
      const t0 = performance.now(), dur = 1400;
      const tick = (t) => {
        const p = Math.min((t - t0) / dur, 1);
        el.textContent = pre + Math.round(end * (1 - Math.pow(1 - p, 3))) + suf;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => counter.observe(el));

  /* Typing role rotator */
  const typed = $('#typed');
  if (typed && !reduced) {
    const words = JSON.parse(typed.dataset.words);
    let w = 0, i = words[0].length, deleting = true;
    const step = () => {
      const word = words[w];
      i += deleting ? -1 : 1;
      typed.textContent = word.slice(0, i);
      let wait = deleting ? 28 : 55;
      if (!deleting && i === word.length) { deleting = true; wait = 2200; }
      else if (deleting && i === 0) { deleting = false; w = (w + 1) % words.length; i = 0; wait = 350; }
      setTimeout(step, wait);
    };
    setTimeout(step, 2600);
  }

  /* Cursor spotlight on cards */
  $$('.card').forEach((card) => card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));

  /* Project filters */
  const filters = $$('.filter');
  const projects = $$('.project');
  const applyFilter = (cat) => {
    filters.forEach((b) => {
      const on = b.dataset.filter === cat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on);
    });
    projects.forEach((p) => {
      const show = cat === 'all' || p.dataset.cat === cat;
      p.classList.toggle('is-hidden', !show);
      p.classList.remove('is-entering');
      if (show) { p.classList.add('is-in'); void p.offsetWidth; p.classList.add('is-entering'); }
    });
  };
  filters.forEach((b) => b.addEventListener('click', () => applyFilter(b.dataset.filter)));
  $$('[data-filter-jump]').forEach((a) => a.addEventListener('click', () => applyFilter(a.dataset.filterJump)));

  /* Toast + copy email */
  const toast = $('#toast');
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2200);
  };
  const copyBtn = $('#copyEmail');
  copyBtn.addEventListener('click', async () => {
    const text = copyBtn.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API is unavailable on file:// in some browsers
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    copyBtn.classList.add('is-done');
    showToast('Email copied to clipboard');
    setTimeout(() => copyBtn.classList.remove('is-done'), 2000);
  });

  /* Contact form → POST /api/contact (SMTP via server.js); mailto fallback when no server is running */
  const form = $('#contactForm');
  const err = $('#formError');
  const submit = $('#formSubmit');
  const fields = $$('.field input, .field textarea', form);
  const setStatus = (msg) => { err.textContent = msg; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bad = fields.filter((f) => !f.value.trim() || !f.checkValidity());
    fields.forEach((f) => f.classList.toggle('is-invalid', bad.includes(f)));
    if (bad.length) {
      setStatus(bad.some((f) => !f.value.trim()) ? 'Please fill in all fields.' : 'Please enter a valid email address.');
      bad[0].focus();
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    setStatus('');
    submit.disabled = true;
    submit.firstElementChild.textContent = 'Sending…';

    let res;
    try {
      res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    } catch { /* no server (file:// or static host) → fall through to mailto */ }

    submit.disabled = false;
    submit.firstElementChild.textContent = 'Send message';

    if (!res || res.status === 404 || res.status === 405) {
      const body = `${data.message.trim()}\n\n— ${data.name.trim()} (${data.email.trim()})`;
      window.location.href = `mailto:naeem.comsats.bscs@gmail.com?subject=${encodeURIComponent(data.subject.trim())}&body=${encodeURIComponent(body)}`;
      showToast('Opening your email app…');
      return;
    }
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      $('#successName').textContent = data.name.trim().split(/\s+/)[0];
      $('#successEmail').textContent = data.email.trim();
      form.reset();
      form.classList.add('is-sent');
      $('#successTitle').focus({ preventScroll: true });
      form.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      showToast('Message sent');
    } else {
      setStatus(json.error || 'Something went wrong. Please email me directly.');
    }
  });
  fields.forEach((f) => f.addEventListener('input', () => f.classList.remove('is-invalid')));
  $('#sendAnother').addEventListener('click', () => {
    form.classList.remove('is-sent');
    fields[0].focus();
  });
})();
