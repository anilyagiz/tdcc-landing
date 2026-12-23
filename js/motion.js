// Motion for the marketplace pages: count-up
// numbers, a listings ticker, staggered reveals, cursor spotlights, a typing
// terminal, and scroll-drawn step lines. Everything is opt-in through data
// attributes, pauses when off screen, and stays still for people who ask
// their system for reduced motion.
(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Run `fn(entry)` when an element scrolls into view (once unless `keep`).
  function onView(el, fn, { keep = false, margin = "0px 0px -10% 0px" } = {}) {
    if (!("IntersectionObserver" in window)) { fn({ isIntersecting: true }); return; }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (keep) fn(e);
        else if (e.isIntersecting) { fn(e); io.unobserve(e.target); }
      }
    }, { rootMargin: margin });
    io.observe(el);
  }

  // ---------- reveal ----------
  function reveal(root = document) {
    root.querySelectorAll(".reveal:not(.in)").forEach((el) => onView(el, () => el.classList.add("in")));
    root.querySelectorAll("[data-stagger]").forEach((group) => {
      if (group.dataset.staggered) return;
      group.dataset.staggered = "1";
      onView(group, () => stagger(group));
    });
  }
  function stagger(group, selector = group.dataset.stagger || ":scope > *") {
    const items = [...group.querySelectorAll(selector)];
    items.forEach((el, i) => {
      el.classList.add("st-item");
      el.style.setProperty("--st-delay", `${Math.min(i, 14) * 55}ms`);
      requestAnimationFrame(() => el.classList.add("st-in"));
    });
  }

  // ---------- count-up ----------
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function count(el, to, { duration = 1100, format = (n) => Math.round(n).toLocaleString("en-US") } = {}) {
    const from = Number(el.dataset.countNow || 0);
    el.dataset.countNow = String(to);
    if (reduce || from === to) { el.textContent = format(to); return; }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      el.textContent = format(from + (to - from) * ease(t));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- spotlight ----------
  // Children matching `data-spotlight` get --mx/--my where the cursor is.
  function spotlight(root) {
    const sel = root.dataset.spotlight || ".spot";
    root.addEventListener("pointermove", (e) => {
      const el = e.target.closest(sel);
      if (!el || !root.contains(el)) return;
      el.classList.add("spot");
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  // ---------- ticker ----------
  // Fills a marquee with items and duplicates them for a seamless loop.
  function ticker(el, items) {
    const track = el.querySelector(".ticker-track") || el.appendChild(Object.assign(document.createElement("div"), { className: "ticker-track" }));
    if (!items.length) { el.hidden = true; return; }
    el.hidden = false;
    const html = items.map((i) => `<span class="ticker-item">${i}</span>`).join("");
    track.innerHTML = html + html.replace(/class="ticker-item"/g, 'class="ticker-item" aria-hidden="true"');
    const px = track.scrollWidth / 2;
    track.style.setProperty("--ticker-dur", `${Math.max(20, px / 45)}s`);
  }

  // ---------- typing terminal ----------
  // <pre data-typing> with lines in data-lines (JSON): [{t:"$ cmd", k:"cmd"}, {t:"output"}]
  function typing(el) {
    let lines;
    try { lines = JSON.parse(el.dataset.lines); } catch { return; }
    const render = (upto, partial) => {
      el.innerHTML = lines.slice(0, upto).map((l) => line(l)).join("") + (partial !== undefined ? line({ ...lines[upto], t: partial }, true) : "");
    };
    const line = (l, cursor = false) => `<span class="tl ${l.k || "out"}">${esc(l.t)}${cursor ? '<i class="caret"></i>' : ""}</span>`;
    if (reduce) { render(lines.length); return; }
    let visible = false, running = false;
    const run = async () => {
      if (running) return;
      running = true;
      while (visible) {
        for (let i = 0; i < lines.length && visible; i++) {
          const l = lines[i];
          if (l.k === "cmd") {
            const per = l.t.length > 60 ? 9 : 22;
            for (let c = 2; c <= l.t.length && visible; c++) { render(i, l.t.slice(0, c)); await wait(per + Math.random() * per); }
            await wait(320);
          } else {
            await wait(l.k === "ok" ? 520 : 140);
          }
          render(i + 1);
        }
        await wait(4200);
      }
      running = false;
    };
    onView(el, (e) => { visible = e.isIntersecting; if (visible) run(); }, { keep: true, margin: "0px" });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- step line ----------
  // A vertical line that fills as the list scrolls through the viewport.
  function drawLine(list) {
    if (reduce) { list.style.setProperty("--draw", "1"); return; }
    let active = false;
    const update = () => {
      if (!active) return;
      const r = list.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (vh * 0.75 - r.top) / r.height));
      list.style.setProperty("--draw", p.toFixed(3));
    };
    onView(list, (e) => { active = e.isIntersecting; update(); }, { keep: true, margin: "0px" });
    window.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  }

  function init() {
    document.querySelectorAll("[data-spotlight]").forEach(spotlight);
    document.querySelectorAll("pre[data-typing]").forEach(typing);
    document.querySelectorAll("[data-draw]").forEach(drawLine);
    document.querySelectorAll("[data-count]").forEach((el) => {
      const dec = Number(el.dataset.decimals) || 0;
      onView(el, () => count(el, Number(el.dataset.count) || 0, { format: (n) => n.toFixed(dec) }));
    });
    reveal();
  }

  window.TDCCMotion = { count, ticker, stagger, reveal, reduce };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
