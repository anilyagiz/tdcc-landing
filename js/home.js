// Home page: the working product views (rental request, chat, job, earnings) and
// the scroll-driven pieces around them. The dot-matrix scenes are js/scene.js.
(() => {
  const $ = (id) => document.getElementById(id), all = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const fill = (el) => el.style.setProperty('--f', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
  const seen = (el, fn, opt) => { const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); fn(e.target); } }), opt || { threshold: 0.2 }); io.observe(el); };
  all('.rise').forEach((el) => seen(el, (t) => t.classList.add('in'), { threshold: 0.12 }));

  // ---------- rental request: a rehearsal, nothing is sent ----------
  const ticket = $('ticket');
  if (ticket) {
    const h = $('t-h'), RATE = 2.1, say = ['Draft', 'Requested', 'Accepted', 'Running'], go = ['Try a request', 'Asking the host', 'Opening the machine', 'Start again']; let timers = [];
    const step = (n) => { ticket.dataset.step = n; $('t-state').textContent = say[n]; $('t-go').firstElementChild.textContent = go[n]; };
    const sum = () => { $('t-sum').textContent = '$' + (h.value * RATE).toFixed(2); $('t-hours').textContent = h.value; fill(h); };
    const reset = () => { timers.forEach(clearTimeout); timers = []; step(0); };
    h.addEventListener('input', () => { sum(); if (ticket.dataset.step !== '0') reset(); });
    const seg = all('.seg button', ticket), pick = (b) => { seg.forEach((x) => { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; }); $('t-line').textContent = b.dataset.line; };
    seg.forEach((b, i) => { b.addEventListener('click', () => pick(b)); b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = seg[(i + d + seg.length) % seg.length]; pick(n); n.focus(); } }); });
    ticket.addEventListener('submit', (e) => { e.preventDefault(); if (ticket.dataset.step !== '0') return reset(); step(1); timers = [setTimeout(() => step(2), 1300), setTimeout(() => step(3), 2500)]; });
    pick(seg[0]); sum();
  }

  // ---------- chat: the answer arrives word by word, and so does the bill ----------
  const answer = $('talk-a');
  if (answer) {
    const words = answer.textContent.split(' '); answer.innerHTML = words.map((w) => `<span class="${still ? '' : 'wait'}">${w}</span>`).join(' ');
    const spans = all('span', answer), count = (n) => { $('talk-n').textContent = Math.round(n * 1.3) + ' tokens'; };
    if (still) count(words.length); else seen(answer, () => { let i = 0; const next = () => { if (i >= spans.length) return; spans[i++].classList.remove('wait'); count(i); setTimeout(next, 45 + Math.random() * 60); }; setTimeout(next, 500); }, { threshold: 0.6 });
  }

  // ---------- job: the record on the right follows the step on the left ----------
  const steps = all('.steps li'), job = document.querySelector('.job'), rows = document.querySelector('.rows'); let at = 0, shown = 0, goal = 0;
  const TOTAL = [0, 0, 1440, 2000];
  const count = () => { shown += (goal - shown) * 0.08; if (Math.abs(goal - shown) < 1) shown = goal; rows.textContent = Math.round(shown).toLocaleString('en-US') + ' / 2,000'; if (shown !== goal) requestAnimationFrame(count); };
  const creed = document.querySelector('[data-words]');
  if (creed) creed.innerHTML = creed.textContent.split(' ').map((w) => `<span>${w}</span>`).join(' ');
  const lit = creed ? all('span', creed) : []; let busy = false;
  const scroll = () => {
    busy = false; const H = innerHeight;
    if (steps.length) { const line = H * (innerWidth < 900 ? 0.78 : 0.6); let n = 0; steps.forEach((s, i) => { if (s.getBoundingClientRect().top < line) n = i; }); if (n !== at) { at = n; job.dataset.step = n; steps.forEach((s, i) => s.classList.toggle('on', i === n)); goal = TOTAL[n]; count(); } }
    if (lit.length && !still) { const r = creed.getBoundingClientRect(), k = clamp((H * 0.86 - r.top) / (H * 0.5)); lit.forEach((s, i) => s.style.setProperty('--o', clamp(k * (lit.length + 5) - i) .toFixed(2))); }
  };
  addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(scroll); } }, { passive: true }); addEventListener('resize', scroll); scroll();

  // ---------- four panels, one open ----------
  const fan = all('.fan article');
  fan.forEach((a) => a.querySelector('button').addEventListener('click', () => fan.forEach((x) => { x.classList.toggle('on', x === a); x.querySelector('button').setAttribute('aria-expanded', x === a); })));

  // ---------- questions: one is always open ----------
  const qs = all('.faq details');
  qs.forEach((d) => d.querySelector('summary').addEventListener('click', (e) => { e.preventDefault(); if (innerWidth < 900 && d.open) { d.open = false; return; } qs.forEach((x) => { x.open = x === d; }); }));

  // ---------- earnings ----------
  const form = $('earn'), plot = $('plot');
  if (form) {
    const FEE = 0.1, DAYS = 30, [n, p, h] = ['e-n', 'e-p', 'e-h'].map($); // the fee is PLATFORM_FEE_BPS in wrangler.toml
    plot.innerHTML = Array.from({ length: DAYS }, (_, i) => `<i style="--i:${i}"></i>`).join(''); const bars = all('i', plot);
    const update = () => {
      for (const el of [n, p, h]) { fill(el); el.parentElement.querySelector('output').textContent = el === p ? '$' + Number(p.value).toFixed(2) : el.value; }
      const sum = n.value * p.value * h.value * DAYS * (1 - FEE); $('earn-sum').textContent = '$' + Math.round(sum).toLocaleString('en-US');
      const top = 20 + 80 * Math.pow(sum / (8 * 10 * 24 * DAYS * (1 - FEE)), 0.26); bars.forEach((b, i) => b.style.setProperty('--h', (top * (i + 1) / DAYS).toFixed(1)));
    };
    form.addEventListener('input', update); form.addEventListener('submit', (e) => e.preventDefault()); update();
  }
})();
