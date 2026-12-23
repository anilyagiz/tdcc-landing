// Home page: the host earnings calculator. The 3D story is js/field.js.
(() => {
  const form = document.getElementById('earn');
  if (!form) return;
  const FEE = 0.1; // PLATFORM_FEE_BPS in wrangler.toml
  const DAYS = 30;
  const [n, p, h] = ['e-n', 'e-p', 'e-h'].map((id) => document.getElementById(id));
  const usd = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const update = () => {
    for (const el of [n, p, h]) {
      el.style.setProperty('--f', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
      el.parentElement.querySelector('output').textContent = el === p ? '$' + Number(p.value).toFixed(2) : el.value;
    }
    document.getElementById('earn-sum').textContent = usd(n.value * p.value * h.value * DAYS * (1 - FEE));
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  update();
})();
