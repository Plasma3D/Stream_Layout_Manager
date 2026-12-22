/* Logo transition: plays when the state gets cmd { name: 'transition', id }.
   Timing contract with the control panel (autoscore-ui.js):
     0 ms     bands start sweeping in
     ~760 ms  screen fully covered  -> the panel switches the OBS scene at 800 ms
     1300 ms  everything sweeps off to the right, done at ~2050 ms
   URL options: ?preview (dark background), ?play (play once on load),
                ?freeze=<ms> (play and stop at that time, for screenshots). */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const params = new URLSearchParams(location.search);
  if (params.has('preview')) document.body.classList.add('preview');

  const stage = $('#stage');
  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = Math.abs(s - 1) < 0.001 ? '' : `scale(${s})`;
  }
  addEventListener('resize', fit); fit();

  const SMOOTH = { io: 'cubic-bezier(.75,0,.2,1)', back: 'cubic-bezier(.34,1.56,.64,1)', out: 'cubic-bezier(.16,1,.3,1)', in: 'cubic-bezier(.7,0,.84,0)' };
  const PIXEL = { io: 'steps(8, end)', back: 'steps(6, end)', out: 'steps(6, end)', in: 'steps(5, end)' };
  let E = SMOOTH;

  const bands = ['.b1', '.b2', '.b3', '.cover'].map(s => $(s));
  const mark = $('.mark'), logoBox = $('.mark-logo'), rule = $('.mark-rule'), nameEl = $('.mark-name');
  const OFF_L = 'translateX(-120%) skewX(-14deg)', ON = 'translateX(0) skewX(-14deg)', OFF_R = 'translateX(120%) skewX(-14deg)';
  const IN_MS = 520, STAGGER = 70, OUT_AT = 1300;

  let running = [];
  function A(el, kf, o) { const a = el.animate(kf, { fill: 'both', ...o }); running.push(a); return a; }

  function play(freezeAt) {
    running.forEach(a => a.cancel()); running = [];
    // in: bottom band first, dark cover last
    bands.forEach((b, i) => A(b, [{ transform: OFF_L }, { transform: ON }], { duration: IN_MS, delay: i * STAGGER, easing: E.io }));
    // out: top (cover) first so the colours flash past on the way out
    [...bands].reverse().forEach((b, i) =>
      A(b, [{ transform: ON }, { transform: OFF_R }], { duration: IN_MS, delay: OUT_AT + i * STAGGER, easing: E.io, composite: 'replace', fill: 'forwards' }));
    // logo mark
    A(mark, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 560 });
    A(logoBox, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: .7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 520, delay: 540, easing: E.out });
    A(rule, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420, delay: 700, easing: E.out });
    A(nameEl, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 760, easing: E.out });
    A(mark, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.06)' }], { duration: 240, delay: OUT_AT - 60, easing: E.in, fill: 'forwards', composite: 'replace' });
    if (freezeAt != null) running.forEach(a => { a.pause(); a.currentTime = freezeAt; });
    else Promise.all(running.map(a => a.finished.catch(() => {}))).then(() => { running.forEach(a => a.cancel()); running = []; });
  }

  // ---------- state ----------
  const hexRgb = h => /^#[0-9a-f]{6}$/i.test(h || '');
  function initials(str) { // same rule as the overlay's logo fallback
    const w = (str || '').trim().split(/\s+/).filter(Boolean);
    const first = x => Array.from(x.replace(/[^\p{L}\p{N}]/gu, ''))[0] || '';
    const out = w.length > 1 ? w.slice(0, 3).map(first).join('') : Array.from((w[0] || '').replace(/[^\p{L}\p{N}]/gu, '')).slice(0, 3).join('');
    return out.toUpperCase();
  }
  let lastCmd = null, logoUrl = null;
  function render(st) {
    const style = ['retro', 'pro', 'skate', 'tv70'].includes(params.get('style') || st.style) ? (params.get('style') || st.style) : 'neon';
    document.body.className = document.body.className.replace(/\bstyle-\w+/g, '').trim() + ' style-' + style;
    E = style === 'retro' ? PIXEL : SMOOTH;
    const t = st.theme || {};
    for (const k of ['p1', 'p2', 'accent']) if (hexRgb(t[k])) document.documentElement.style.setProperty('--' + k, t[k]);
    if (style === 'pro') document.documentElement.style.setProperty('--ink', '#101217');
    else document.documentElement.style.removeProperty('--ink');

    nameEl.textContent = st.event || '';
    $('.logo-fallback').textContent = initials(st.event);
    const img = $('.logo');
    if ((st.logo || '') !== logoUrl) {
      logoUrl = st.logo || '';
      if (logoUrl) { img.onload = () => logoBox.classList.add('has-logo'); img.onerror = () => logoBox.classList.remove('has-logo'); img.src = logoUrl; }
      else { img.removeAttribute('src'); logoBox.classList.remove('has-logo'); }
    }

    const cmd = st.cmd || {};
    if (lastCmd === null) {
      lastCmd = cmd.id || 0; // never replay an old command when the source (re)loads
      if (params.has('freeze')) document.fonts.ready.then(() => setTimeout(() => play(Number(params.get('freeze')) || 0), 300));
      else if (params.has('play')) setTimeout(() => play(), 300);
      return;
    }
    if (cmd.id !== lastCmd) {
      lastCmd = cmd.id;
      // skip stale commands (e.g. the source was hidden and caught up late)
      if (cmd.name === 'transition' && Math.abs(Date.now() - Number(cmd.id)) < 4000) play();
    }
  }
  Sync.on(render);
})();
