(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const params = new URLSearchParams(location.search);
  // game = in-game HUD; break = versus screen; casters = commentary cam;
  // bracket = one start.gg bracket (?group=<id> pins it); pools = every pool of a phase (?phase=<id>)
  // (casters, bracket + pools are built on the break screen: same background, header and ticker)
  // playcam = the player camera, both players' names + score under it (commentary screen's layout)
  // replay = instant replay: the play cam layout, an OBS media source plays the clip in the hole
  // custom = a screen made in the layout editor (?scene=custom&screen=<id>): only the layout's own blocks
  // ?scene=soon / ?scene=brb: the break screen with a countdown (Starting soon / Be right back)
  const CD = ['soon', 'brb'].includes(params.get('scene')) ? params.get('scene') : '';
  const SOON = !!CD;
  const SCENE = SOON ? 'break' : ['break', 'casters', 'bracket', 'pools', 'playcam', 'replay', 'custom'].includes(params.get('scene')) ? params.get('scene') : 'game';
  document.body.classList.add('scene-' + SCENE);
  if (SOON) document.body.classList.add('scene-soon', 'scene-' + CD);
  const PC = SCENE === 'playcam' || SCENE === 'replay';
  if (PC) document.body.classList.add('scene-casters'); // same layout
  if (SCENE === 'replay') document.body.classList.add('scene-playcam');
  if (SCENE === 'pools') document.body.classList.add('scene-bracket'); // same layout
  const PIN_GROUP = params.get('group') || '', PIN_PHASE = params.get('phase') || '';
  if (params.has('preview')) document.body.classList.add('preview');
  const SHOW_REF = params.has('bg'); // ?bg (or the old ?bg=sf6): show the selected game's HUD reference behind the in-game overlay

  // ---------- stage scaling (OBS = 1920x1080, previews get scaled) ----------
  const stage = $('#stage');
  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = Math.abs(s - 1) < 0.001 ? '' : `scale(${s})`;
  }
  addEventListener('resize', fit); fit();

  // ---------- animation helpers ----------
  const E = {
    out: 'cubic-bezier(.16,1,.3,1)', back: 'cubic-bezier(.34,1.56,.64,1)',
    in: 'cubic-bezier(.7,0,.84,0)', io: 'cubic-bezier(.65,0,.35,1)', snap: 'cubic-bezier(.2,1.6,.4,1)',
  };
  const E_SMOOTH = { ...E };
  const E_PIXEL = { out: 'steps(6, end)', back: 'steps(5, end)', in: 'steps(4, end)', io: 'steps(6, end)', snap: 'steps(4, end)' };
  let STYLE = '';
  const SNAP = params.get('snap') === '1'; // static screenshot mode: skip animations
  const wait = ms => new Promise(r => setTimeout(r, SNAP ? 0 : ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  function A(el, kf, o = {}) {
    if (!el || SNAP) return Promise.resolve();
    const a = el.animate(kf, { duration: 500, easing: E.out, fill: 'backwards', ...o });
    return a.finished.catch(() => { });
  }
  function mk(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function cancelScripted(root) { // cancel our WAAPI animations, keep CSS keyframe loops alive
    root.getAnimations({ subtree: true }).forEach(a => { if (!('animationName' in a)) a.cancel(); });
  }
  function queue() { let q = Promise.resolve(); return fn => (q = q.then(fn, fn)); }

  // ---------- text with animated swap + auto fit ----------
  function fitText(box, txt) {
    const inner = txt.firstChild;
    txt.style.fontSize = '';
    const avail = box.clientWidth, w = inner.offsetWidth;
    if (avail && w > avail) {
      const fs = parseFloat(getComputedStyle(txt).fontSize);
      txt.style.fontSize = Math.floor(fs * (avail / w) * 0.97) + 'px';
    }
  }
  function setText(box, text, { animate = true, dir = 1, autoWidth = false, html = null } = {}) {
    if (!box) return false;
    text = (text ?? '').toString();
    if (box._t === text) return false;
    const first = box._t === undefined;
    box._t = text;
    const old = box.querySelector('.txt:not(.out)');
    const nu = mk('span', 'txt'); const inner = mk('span', 'inner', html == null ? text : null);
    if (html != null) inner.innerHTML = html;
    nu.append(inner);
    box.append(nu);
    if (autoWidth) { box._auto = true; box.style.width = Math.ceil(nu.firstChild.offsetWidth + 6) + 'px'; }
    fitText(box, nu);
    if (!animate || first) { if (old) old.remove(); return true; }
    if (old) {
      old.classList.add('out');
      A(old, [{ transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' }, { transform: `translateY(${-dir * 100}%)`, opacity: 0, filter: 'blur(4px)' }],
        { duration: 260, easing: E.in, fill: 'forwards' }).then(() => old.remove());
    }
    A(nu, [{ transform: `translateY(${dir * 100}%) skewX(-12deg)`, opacity: 0 }, { transform: 'translateY(0) skewX(0)', opacity: 1 }],
      { duration: 560, delay: old ? 140 : 0, easing: E.back });
    return true;
  }
  function refitAll() {
    $$('.txtbox').forEach(b => {
      const t = b.querySelector('.txt:not(.out)'); if (!t) return;
      if (b._auto) { t.style.fontSize = ''; b.style.width = Math.ceil(t.firstChild.offsetWidth + 6) + 'px'; }
      fitText(b, t);
    });
  }
  if (document.fonts) document.fonts.ready.then(() => { refitAll(); setTimeout(refitAll, 400); });

  // ---------- element map ----------
  const root = SCENE === 'game' ? $('#game') : $('#break');
  const S = {};
  for (const p of ['p1', 'p2']) {
    const r = $(`[data-side="${p}"]`, root);
    S[p] = {
      r, name: $('.name', r), team: $('.team', r), digits: $('.digits', r), flash: $('.flash', r), fx: $('.fx', r),
      wl: $('.wl', r), scoreBox: $('.score, .b-score', r), plate: $('.plate, .b-names', r),
      ribbon: $('.win-ribbon', r), initial: $('.initial', r), cam: $('.b-cam', r),
      flag: $('.flag', r), tlogo: $('.tlogo', r), photo: $('.b-photo', r),
    };
  }
  const roundText = $('.round-text', root), bo = $('.bo', root);

  function hexRgb(h) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(h || '');
    return m ? `${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)}` : null;
  }
  function applyTheme(t) {
    const st = document.documentElement.style;
    for (const [k, v] of [['p1', t.p1], ['p2', t.p2], ['accent', t.accent]]) {
      const rgb = hexRgb(v); if (!rgb) continue;
      st.setProperty('--' + k, v);
      st.setProperty('--' + (k === 'accent' ? 'acc' : k) + 'rgb', rgb);
    }
  }

  // ---------- score ----------
  function setScore(p, val, animate) {
    const s = S[p], d = s.digits;
    const old = d.querySelector('.d:not(.out)');
    const oldVal = old ? Number(old.textContent) : null;
    if (oldVal === val) return;
    const nu = mk('span', 'd', String(val));
    d.append(nu);
    if (!animate || !old) { if (old) old.remove(); return; }
    const up = val > oldVal;
    old.classList.add('out');
    A(old, [{ transform: 'translateY(0) scale(1)', opacity: 1 }, { transform: `translateY(${up ? -110 : 110}%) scale(.5)`, opacity: 0 }],
      { duration: 280, easing: E.in, fill: 'forwards' }).then(() => old.remove());
    A(nu, [{ transform: `translateY(${up ? 120 : -120}%) scale(1.5) rotate(${up ? -8 : 8}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 620, delay: 80, easing: E.snap });
    if (up) impact(p); else A(s.scoreBox, [{ filter: 'brightness(.5)' }, { filter: 'none' }], { duration: 500 });
  }

  function impact(p) {
    const s = S[p], big = SCENE === 'break' ? 1.7 : 1;
    A(s.flash, [{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
    A(s.scoreBox, [{ transform: 'scale(1)' }, { transform: 'scale(1.28)', offset: 0.12 }, { transform: 'scale(.96)', offset: 0.45 }, { transform: 'scale(1)' }],
      { duration: 620, easing: 'ease-out' });
    // hit-stop style shake on the name plate
    A(s.plate, [{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,2px)' }, { transform: 'translate(7px,-2px)' },
      { transform: 'translate(-5px,1px)' }, { transform: 'translate(3px,0)' }, { transform: 'translate(0,0)' }],
      { duration: 340, easing: 'linear', delay: 40 });
    // shockwave rings
    for (const [i, col] of [['0', '#fff'], ['1', 'var(--c)']]) {
      const ring = mk('i', 'ring'); ring.style.setProperty('--col', col); s.fx.append(ring);
      A(ring, [{ transform: 'scale(.2)', opacity: 1, borderWidth: '8px' }, { transform: `scale(${2.6 * big})`, opacity: 0, borderWidth: '1px' }],
        { duration: 650, delay: i * 110, fill: 'both' }).then(() => ring.remove());
    }
    // speed lines
    for (const r of [-18, 18]) {
      const sp = mk('i', 'spark'); s.fx.append(sp);
      A(sp, [{ transform: `rotate(${r}deg) scaleX(0)`, opacity: 1 }, { transform: `rotate(${r}deg) scaleX(${3.2 * big})`, opacity: 0 }],
        { duration: 420, fill: 'both' }).then(() => sp.remove());
    }
    // shards
    const cols = ['var(--c)', 'var(--accent)', '#fff'];
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = i * (360 / n) + rand(-8, 8), dist = rand(60, 140) * big;
      const el = mk('i', 'shard'); el.style.setProperty('--col', cols[i % 3]);
      el.style.width = rand(10, 22) * big + 'px';
      s.fx.append(el);
      A(el, [{ transform: `rotate(${a}deg) translateX(${12 * big}px) scaleX(1)`, opacity: 1 },
        { transform: `rotate(${a}deg) translateX(${dist}px) scaleX(.15)`, opacity: 0 }],
        { duration: rand(450, 800), easing: E.out, fill: 'both' }).then(() => el.remove());
    }
    // quick light sweep on the plate
    const sw = mk('div', 'sheen'); sw.style.animation = 'none'; sw.style.zIndex = 4;
    s.plate.append(sw);
    A(sw, [{ transform: 'translateX(-160%) skewX(-20deg)' }, { transform: 'translateX(380%) skewX(-20deg)' }],
      { duration: 650, easing: E.io, fill: 'both' }).then(() => sw.remove());
  }

  // ---------- W / L tags, winner ----------
  function setWL(p, tag, animate) {
    const el = S[p].wl; if (!el) return;
    tag = tag === 'W' || tag === 'L' ? tag : '';
    if (el._t === tag) return; el._t = tag;
    if (tag) {
      el.textContent = tag; el.className = 'wl ' + tag;
      el.style.opacity = 1; el.style.transform = 'scale(1) skewX(-10deg)';
      if (animate) A(el, [{ transform: 'scale(0) skewX(-10deg) rotate(-120deg)', opacity: 0 }, { transform: 'scale(1) skewX(-10deg)', opacity: 1 }], { duration: 550, easing: E.back });
    } else {
      el.style.opacity = 0; el.style.transform = 'scale(0) skewX(-10deg)';
      if (animate) A(el, [{ transform: 'scale(1) skewX(-10deg)', opacity: 1 }, { transform: 'scale(0) skewX(-10deg)', opacity: 0 }], { duration: 250, easing: E.in, fill: 'none' });
    }
  }
  function setWinner(p, win, animate) {
    const s = S[p];
    if (s._win === win) return; s._win = win;
    s.plate.classList.toggle('winner', win);
    if (win && animate && s.ribbon) {
      A(s.ribbon, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', offset: 0.18 }, { clipPath: 'inset(0 0% 0 0)', offset: 0.82 }, { clipPath: 'inset(0 0 0 100%)' }],
        { duration: 2800, delay: 450, easing: E.io });
      A($('.win-ribbon', s.r), [{ letterSpacing: '30px' }, { letterSpacing: '8px', offset: 0.25 }, { letterSpacing: '8px' }], { duration: 2800, delay: 450 });
    }
  }

  // ---------- flags + team logos ----------
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function setFlag(el, code, animate) {
    if (!el) return;
    code = (code || '').toLowerCase().replace(/[^a-z-]/g, '');
    const key = code + '|' + STYLE;
    if (el._c === key) return; el._c = key;
    const img = $('img', el);
    $('.cc', el).textContent = code.toUpperCase();
    el.classList.toggle('on', !!code);
    el.classList.remove('has-img');
    if (!code) { img.removeAttribute('src'); return; }
    img.onload = () => el.classList.add('has-img');
    img.onerror = () => el.classList.remove('has-img');
    img.src = STYLE === 'retro' ? `https://flagcdn.com/w40/${code}.png` : `https://flagcdn.com/${code}.svg`;
    if (animate) A(el, [{ transform: 'skewX(-8deg) scale(0) rotate(-30deg)' }, { transform: 'skewX(-8deg)' }], { duration: 500, easing: E.back });
  }
  function setTeamLogo(el, url, animate) {
    if (!el) return;
    url = url || '';
    if (el._u === url) return; el._u = url;
    const img = $('img', el);
    el.classList.remove('on');
    if (!url) { img.removeAttribute('src'); return; }
    img.onload = () => { el.classList.add('on'); if (animate) A(el, [{ transform: 'scale(0) rotate(90deg)' }, { transform: 'none' }], { duration: 550, easing: E.back }); };
    img.onerror = () => el.classList.remove('on');
    img.src = url;
  }

  // ---------- logo ----------
  function initials(str) {
    const w = (str || '').trim().split(/\s+/).filter(Boolean);
    const first = x => Array.from(x.replace(/[^\p{L}\p{N}]/gu, ''))[0] || '';
    const out = w.length > 1 ? w.slice(0, 3).map(first).join('') : Array.from((w[0] || '').replace(/[^\p{L}\p{N}]/gu, '')).slice(0, 3).join('');
    return out.toUpperCase();
  }
  function setLogo(url, event, animate) {
    for (const img of $$('.logo', root)) {
      const holder = img.parentElement;
      holder.querySelector('.logo-fallback').textContent = initials(event);
      if (img._u === url) continue;
      img._u = url;
      if (url) {
        img.onload = () => holder.classList.add('has-logo');
        img.onerror = () => holder.classList.remove('has-logo');
        img.src = url;
      } else { img.removeAttribute('src'); holder.classList.remove('has-logo'); }
      if (animate) A(holder, [{ transform: 'rotateY(90deg) scale(.8)' }, { transform: 'none' }], { duration: 700, easing: E.back });
    }
  }

  // ---------- frame drawing (camera boxes) ----------
  function drawFrame(frame, delay = 0, slow = 1) {
    const d = 230 * slow;
    const seq = [['.edge.t', 'scaleX'], ['.edge.r', 'scaleY'], ['.edge.b', 'scaleX'], ['.edge.l', 'scaleY']];
    seq.forEach(([sel, ax], i) => A($(sel, frame), [{ transform: `${ax}(0)` }, { transform: `${ax}(1)` }], { duration: d, delay: delay + i * d * 0.8, easing: E.io }));
    const off = { tl: [-50, -50], tr: [50, -50], bl: [-50, 50], br: [50, 50] };
    for (const [k, [x, y]] of Object.entries(off)) {
      A($('.corner.' + k, frame), [{ transform: `translate(${x}px,${y}px) scale(1.8)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 500, delay: delay + d * 2.6, easing: E.back });
    }
    return delay + d * 2.6 + 500;
  }

  // =====================================================================
  //  IN-GAME SCENE  (top strip above the health bars + slim bottom bar)
  // =====================================================================
  const topEl = $('#top'), botEl = $('#bottom');
  const cornerL = $('.corner-info.cl'), cornerR = $('.corner-info.cr');

  // show/hide helper: keeps intro/outro animations in order, never overlapping
  function toggler(el, enter, leave) {
    let shown = false; const q = queue();
    const fn = v => {
      v = !!v; if (v === shown) return; shown = v;
      q(async () => {
        if (v) { cancelScripted(el); el.classList.remove('hidden'); await enter(); }
        else { await leave(); el.classList.add('hidden'); cancelScripted(el); }
      });
    };
    fn.replay = () => { if (shown) q(async () => { await leave(); await wait(120); cancelScripted(el); await enter(); }); };
    fn.reenter = () => { if (shown) q(async () => { cancelScripted(el); await enter(); }); }; // play the intro again, no outro first
    return fn;
  }
  const OUT = { fill: 'forwards', easing: E.in };

  const showTop = toggler(topEl, async () => {
    A($('.tp-center', topEl), [{ transform: 'translateY(-110%)' }, { transform: 'none' }], { duration: 500, easing: E.back });
    for (const [i, p] of [[0, 'p1'], [1, 'p2']]) {
      const s = S[p], dx = p === 'p1' ? -1 : 1;
      A(s.r, [{ transform: 'translateY(-115%)' }, { transform: 'none' }], { duration: 650, delay: 120 + i * 90, easing: E.out });
      A($('.plate-content', s.r), [{ transform: `translateX(${dx * 60}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: 380 + i * 90 });
      A(s.digits, [{ transform: 'translateY(-100%) scale(1.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: 600, easing: E.snap });
      A(s.flash, [{ opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { opacity: 0 }], { duration: 600, delay: 600 });
    }
    await wait(1250);
  }, async () => {
    for (const [i, p] of [[0, 'p1'], [1, 'p2']]) A(S[p].r, [{ transform: 'none' }, { transform: 'translateY(-115%)' }], { ...OUT, duration: 380, delay: i * 60 });
    await A($('.tp-center', topEl), [{ transform: 'none' }, { transform: 'translateY(-110%)' }], { ...OUT, duration: 300, delay: 200 });
  });

  const showBottom = toggler(botEl, async () => {
    A(botEl, [{ transform: 'translateX(-50%) translateY(110%)' }, { transform: 'translateX(-50%)' }], { duration: 650, delay: 250, easing: E.out });
    A($('.bt-logo', botEl), [{ transform: 'rotate(-270deg) scale(.2)' }, { transform: 'none' }], { duration: 800, delay: 400, easing: E.back });
    A($('.event-text', botEl), [{ transform: 'translateY(100%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: 550 });
    await wait(1200);
  }, async () => {
    await A(botEl, [{ transform: 'translateX(-50%)' }, { transform: 'translateX(-50%) translateY(110%)' }], { ...OUT, duration: 380 });
  });

  const cornerToggle = el => toggler(el, async () => {
    await A(el, [{ transform: 'translateY(140%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 550, delay: 500, easing: E.back });
  }, async () => {
    await A(el, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(140%)', opacity: 0 }], { ...OUT, duration: 300 });
  });
  const showCornerL = cornerToggle(cornerL), showCornerR = cornerToggle(cornerR);

  function renderGame(st, prev, first) {
    const b = window.SLMLayout && SLMLayout.EDIT ? { show: true, bottom: true, corners: true } : st.board || {}; // the editor shows every part
    setText($('.event-text', botEl), st.event || '', { animate: !first, autoWidth: true });
    for (const [el, text] of [[cornerL, st.casters], [cornerR, st.social]]) {
      el.classList.toggle('empty', !text);
      setText($('.ci-text', el), text || '', { animate: !first, autoWidth: true });
    }

    showTop(b.show);
    showBottom(b.show && b.bottom !== false);
    showCornerL(b.show && b.corners !== false && !!st.casters);
    showCornerR(b.show && b.corners !== false && !!st.social);

    if (!first && st.cmd?.id !== prev.cmd?.id && st.cmd?.name === 'intro') {
      [showTop, showBottom, showCornerL, showCornerR].forEach(t => t.replay());
      if (window.SLMLayout) SLMLayout.intro(300);
    }
  }
  const gameIntro = () => { [showTop, showBottom, showCornerL, showCornerR].forEach(t => t.reenter()); if (window.SLMLayout) SLMLayout.intro(); };

  // =====================================================================
  //  BREAK SCENE
  // =====================================================================
  const brk = $('#break');
  let tickerText = null;
  function setTicker(text) {
    if (text === tickerText) return; tickerText = text;
    const move = $('.tick-move', brk);
    const items = (text || '').split('|').map(s => s.trim()).filter(Boolean);
    move.innerHTML = '';
    if (!items.length) return;
    const runA = mk('span', 'run'), runB = mk('span', 'run');
    move.append(runA, runB);
    let guard = 0;
    do { items.forEach(t => runA.append(mk('span', 'item', t))); } while (runA.offsetWidth < 1900 && ++guard < 20);
    runB.innerHTML = runA.innerHTML;
    move.style.setProperty('--dur', Math.max(10, runA.offsetWidth / 110) + 's');
  }

  async function breakIntro() {
    introAt = performance.now();
    if (window.SLMLayout) SLMLayout.intro(SCENE === 'custom' ? 0 : 400); // custom layout blocks come in with the screen
    if (SCENE === 'custom') return;
    cancelScripted(brk);
    A($('.bg', brk), [{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'none' }], { duration: 1200 });
    A($('.b-brand', brk), [{ transform: 'translateX(-80px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 800, delay: 200 });
    A($('.b-round', brk), [{ transform: 'translateX(80px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 800, delay: 250 });
    A($('.b-status', brk), [{ transform: 'translateY(-60px) scale(1.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 800, delay: 300, easing: E.back });
    for (const [p, dx] of [['p1', -140], ['p2', 140]]) {
      const s = S[p];
      A(s.r, [{ transform: `translateX(${dx}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: 350 });
      drawFrame(s.cam, 450, 1.3);
      A(s.plate, [{ clipPath: p === 'p1' ? 'polygon(100% 0,100% 0,100% 100%,100% 100%)' : 'polygon(0 0,0 0,0 100%,0 100%)' }, { clipPath: getComputedStyle(s.plate).clipPath }], { duration: 700, delay: 900, easing: E.out });
      A(s.digits, [{ transform: 'translateY(100%) scale(1.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: 1300, easing: E.snap });
      A(s.flash, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 600, delay: 1300 });
    }
    // VS slam
    const vs = $('.vs-text', brk), ring = $('.vs-ring', brk);
    A(vs, [{ transform: 'scale(5) rotate(-20deg)', opacity: 0 }, { transform: 'scale(.85) rotate(0)', opacity: 1, offset: 0.55 }, { transform: 'scale(1.05)', offset: 0.8 }, { transform: 'none', opacity: 1 }],
      { duration: 650, delay: 1150, easing: 'cubic-bezier(.5,0,.75,0)' });
    A(ring, [{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(3)', opacity: 0 }], { duration: 700, delay: 1520, fill: 'none' });
    A(stage, [{ translate: '0 0' }, { translate: '-10px 6px' }, { translate: '9px -6px' }, { translate: '-6px 3px' }, { translate: '3px 0' }, { translate: '0 0' }], { duration: 380, delay: 1520, easing: 'linear' });
    A($('.b-casters', brk), [{ transform: 'translateX(-50%) translateY(40px)', opacity: 0 }, { transform: 'translateX(-50%)', opacity: 1 }], { duration: 700, delay: 1500, easing: E.back });
    A($('.b-ticker', brk), [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 700, delay: 1600 });
    if (PC) {
      if (SCENE === 'replay') A($('.rp-tag', brk), [{ transform: 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, delay: 900, easing: E.back });
      drawFrame($('.c-cam', brk), 400, 1.6);
      A($('.pc-name', brk), [{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: 1300, easing: E.back });
    }
    if (SCENE === 'casters') {
      drawFrame($('.c-cam', brk), 400, 1.6);
      $$('.c-caster', brk).forEach((c, i) => A(c, [{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: 1300 + i * 150, easing: E.back }));
    }
    if (SCENE === 'bracket') bracketIntro(450);
    if (SCENE === 'pools') poolsIntro(450);
  }

  // ---------- play cam screen ----------
  function renderPlaycam(st, first) {
    // the box under the camera: both players and the score
    for (const side of ['p1', 'p2']) {
      const p = st[side] || {}, box = $('.pc-p.' + side, brk);
      $('.pc-team', box).textContent = p.team || '';
      $('.pc-team', box).hidden = !p.team;
      setText($('.pc-text', box), p.name || (side === 'p1' ? 'Player 1' : 'Player 2'), { animate: !first, autoWidth: true });
      $('.pc-score', box).textContent = p.score ?? 0;
    }
  }

  // ---------- commentary screen ----------
  function renderCasters(st, first) {
    const names = [st.caster1, st.caster2].map(v => String(v || '').trim());
    // saved before there were two boxes: "A & B" in one line
    if (!names[0] && !names[1] && st.casters) names.splice(0, 2, ...String(st.casters).split(/\s*&\s*/).concat('').slice(0, 2));
    $$('.c-caster', brk).forEach((el, i) => {
      el.classList.toggle('empty', !names[i]);
      setText($('.cname', el), names[i], { animate: !first, autoWidth: true });
    });
    $('.c-names', brk).classList.toggle('solo', !names[0] !== !names[1]);
  }

  // ---------- bracket screen (start.gg, polled every 20 s) ----------
  const BK = { key: '', title: '', timer: 0, built: false, data: null };
  const bkMain = $('.bk-main', brk);
  const bkId = key => key.split('|').slice(0, 2).join('|');
  function bkMsg(text) { bkMain.classList.add('msg'); $('.bk-msg', bkMain).textContent = text; }
  function watchBracket(st) {
    const ev = st.sgg?.eventId || '', g = PIN_GROUP || st.bracket?.groupId || '';
    const key = ev + '|' + g + '|' + (st.p1?.name || '') + '|' + (st.p2?.name || '');
    if (key === BK.key) return;
    const same = bkId(BK.key) === ev + '|' + g;
    BK.key = key;
    if (same && BK.data) return drawBracket(BK.data, st); // only the players on stream changed
    clearTimeout(BK.timer);
    if (!ev) { BK.data = null; return bkMsg('Load your start.gg or Challonge event in the panel (Match tab → Bracket) to show it here'); }
    loadBracket(ev, g);
  }
  async function loadBracket(ev, g) {
    clearTimeout(BK.timer);
    try {
      const r = await fetch(`/api/startgg/bracket?eventId=${encodeURIComponent(ev)}&groupId=${encodeURIComponent(g)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Bracket error ' + r.status);
      if (bkId(BK.key) !== ev + '|' + g) return; // changed meanwhile
      BK.data = j; drawBracket(j, Sync.state);
    } catch (e) { if (!BK.data) bkMsg(e.message); }
    if (!SNAP) BK.timer = setTimeout(() => loadBracket(ev, g), 20000);
  }
  // later rounds only: drop early rounds while they have more than 8 sets
  function bkRounds(sets, side) {
    const by = new Map();
    for (const s of sets) if (side > 0 ? s.round > 0 : s.round < 0) { if (!by.has(s.round)) by.set(s.round, []); by.get(s.round).push(s); }
    let rounds = [...by.keys()].sort((a, b) => Math.abs(a) - Math.abs(b)).map(r => ({ r, sets: by.get(r) }));
    // grand final reset only once it is on
    rounds = rounds.filter(x => !(/reset/i.test(x.sets[0].roundText) && !x.sets.some(s => s.p.some(p => p.name))));
    // start after the last round with more than 8 sets (byes can make an early round small,
    // e.g. losers round 1 of a 50-player bracket, with a big round right after it)
    let big = -1;
    rounds.forEach((x, i) => { if (x.sets.length > 8) big = i; });
    if (big >= 0) rounds = big < rounds.length - 1 ? rounds.slice(big + 1) : rounds.slice(-1);
    for (const x of rounds) x.sets.sort((a, b) => a.identifier.length - b.identifier.length || a.identifier.localeCompare(b.identifier));
    return rounds;
  }
  function bkCard(s, onStream) {
    const names = s.p.map(p => p.name.toLowerCase()).sort().join('|');
    const stream = s.state !== 3 && s.p.every(p => p.name) && names === onStream;
    const card = mk('div', 'bk-set' + (s.state === 2 || stream ? ' live' : '') + (stream ? ' stream' : ''));
    const done = s.state === 3 && s.p.some(q => q.win);
    for (const p of s.p) {
      const row = mk('div', 'bk-p' + (done ? (p.win ? ' win' : ' lose') : ''));
      row.append(mk('span', 'bk-n' + (p.name ? '' : ' tbd'), p.name || 'TBD'));
      const sc = p.score == null ? '' : p.score < 0 ? 'DQ' : String(p.score);
      row.append(mk('span', 'bk-s', sc));
      card.append(row);
    }
    return card;
  }
  // round robin / Swiss (Challonge): the table, and this round's sets next to it
  function drawStandings(j, onStream) {
    const tbl = $('.bk-tbl', bkMain); tbl.innerHTML = '';
    const head = mk('div', 'bk-tr bk-th');
    for (const [c, t] of [['bk-rk', '#'], ['bk-tn', 'PLAYER'], ['bk-tc', 'W'], ['bk-tc', 'L'], ['bk-tc', '+/-']]) head.append(mk('span', c, t));
    tbl.append(head);
    const live = new Set(j.sets.filter(s => s.state === 2).flatMap(s => s.p.map(p => p.name.toLowerCase())));
    const stream = new Set(onStream.split('|').filter(Boolean));
    j.standings.slice(0, 16).forEach((r, i) => {
      const k = r.name.toLowerCase();
      const row = mk('div', 'bk-tr' + (stream.has(k) && stream.size === 2 ? ' stream' : live.has(k) ? ' live' : ''));
      const d = r.gw - r.gl;
      row.append(mk('span', 'bk-rk', String(i + 1)), mk('span', 'bk-tn', r.name), mk('span', 'bk-tc', String(r.w)), mk('span', 'bk-tc', String(r.l)), mk('span', 'bk-tc', (d > 0 ? '+' : '') + d));
      tbl.append(row);
    });
    tbl.style.setProperty('--rows', Math.max(8, Math.min(16, j.standings.length + 1)));
    // the round being played: the first one with an unfinished set (else the last)
    const rounds = [...new Set(j.sets.map(s => Math.abs(s.round)))].sort((a, b) => a - b);
    const cur = rounds.find(r => j.sets.some(s => Math.abs(s.round) === r && s.state !== 3)) ?? rounds[rounds.length - 1];
    const now = $('.bk-now', bkMain); now.innerHTML = '';
    const list = j.sets.filter(s => Math.abs(s.round) === cur && s.p.some(p => p.name)).slice(0, 8);
    now.append(mk('div', 'bk-rt', cur ? 'ROUND ' + cur : ''));
    const box = mk('div', 'bk-sets'); for (const s of list) box.append(bkCard(s, onStream)); now.append(box);
    const h = box.clientHeight || 600;
    now.style.setProperty('--cardH', Math.round(Math.max(40, Math.min(78, h / Math.max(list.length, 4) - 14))) + 'px');
  }
  function drawBracket(j, st) {
    bkMain.classList.remove('msg');
    const title = j.group?.name || '';
    if (title !== BK.title) { BK.title = title; setText(roundText, title || st.round || '', { animate: BK.built }); }
    const onStream = [st.p1?.name, st.p2?.name].map(n => String(n || '').trim().toLowerCase()).sort().join('|');
    bkMain.classList.toggle('rr', !!j.standings);
    if (j.standings) {
      if (!j.standings.length) return bkMsg('No players in this group yet');
      drawStandings(j, onStream);
      if (!BK.built) { BK.built = true; if (performance.now() - introAt > 2500) bracketIntro(0); }
      return;
    }
    const sides = [[$('.bk-w', bkMain), bkRounds(j.sets, 1)], [$('.bk-l', bkMain), bkRounds(j.sets, -1)]];
    bkMain.classList.toggle('single', !sides[1][1].length);
    if (!sides[0][1].length && !sides[1][1].length) return bkMsg('No sets in this bracket yet');
    for (const [sec, rounds] of sides) {
      sec.classList.toggle('off', !rounds.length);
      const cols = $('.bk-cols', sec); cols.innerHTML = '';
      if (!rounds.length) continue;
      const most = Math.max(...rounds.map(x => x.sets.length));
      for (const x of rounds) {
        const col = mk('div', 'bk-col');
        col.append(mk('div', 'bk-rt', x.sets[0].roundText || ''));
        const list = mk('div', 'bk-sets');
        for (const s of x.sets) list.append(bkCard(s, onStream));
        col.append(list); cols.append(col);
      }
      // card height from the real column height: the busiest round fills it
      const h = $('.bk-sets', sec).clientHeight || 300;
      const cardH = Math.round(Math.max(34, Math.min(78, h / most - 12)));
      sec.style.setProperty('--cardH', cardH + 'px');
      sec.classList.toggle('tight', cardH < 52);
    }
    // first data after the page intro already ran: animate the columns in now
    if (!BK.built) { BK.built = true; if (performance.now() - introAt > 2500) bracketIntro(0); }
  }
  // ---------- pools screen: every pool of a phase at a glance (polled every 30 s) ----------
  // ?phase=<id> pins it to one phase; otherwise the first phase with more than one pool.
  const PL = { key: '', title: '', timer: 0, built: false, data: null };
  const plGrid = $('.pl-grid', bkMain);
  function watchPools(st) {
    const ev = st.sgg?.eventId || '', ph = (PIN_PHASE || st.bracket?.phaseId || '') + '~' + (Number(st.bracket?.advance) || 0);
    const key = ev + '|' + ph + '|' + (st.p1?.name || '') + '|' + (st.p2?.name || '');
    if (key === PL.key) return;
    const same = bkId(PL.key) === ev + '|' + ph;
    PL.key = key;
    if (same && PL.data) return drawPools(PL.data, st);
    clearTimeout(PL.timer);
    if (!ev) { PL.data = null; return bkMsg('Load your start.gg or Challonge event in the panel (Match tab → Bracket) to show it here'); }
    loadPools(ev, ph);
  }
  async function loadPools(ev, ph) {
    clearTimeout(PL.timer);
    try {
      const [phase, adv] = ph.split('~');
      const r = await fetch(`/api/startgg/pools?eventId=${encodeURIComponent(ev)}&phaseId=${encodeURIComponent(phase)}&advance=${adv || 0}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Bracket error ' + r.status);
      if (bkId(PL.key) !== ev + '|' + ph) return;
      PL.data = j; drawPools(j, Sync.state);
    } catch (e) { if (!PL.data) bkMsg(e.message); }
    if (!SNAP) PL.timer = setTimeout(() => loadPools(ev, ph), 30000);
  }
  function drawPools(j, st) {
    const pools = j.pools || [];
    if (!pools.length) return bkMsg('No pools in this phase');
    bkMain.classList.remove('msg');
    const title = j.phase?.name || '';
    if (title !== PL.title) { PL.title = title; setText(roundText, title, { animate: PL.built }); }
    // grid: as square-ish as the 16:9 area allows
    const n = pools.length, cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.6)))), rows = Math.ceil(n / cols);
    plGrid.style.setProperty('--plCols', cols);
    plGrid.style.setProperty('--plRows', rows);
    const cardH = ((bkMain.clientHeight || 798) - (rows - 1) * 16) / rows;
    // text grows with the card (few pools = big cards), shrinks for many pools
    const sc = Math.max(.7, Math.min(1.6, cardH / 240));
    plGrid.style.setProperty('--plS', sc.toFixed(3));
    const lines = Math.max(1, Math.min(6, Math.floor((cardH - 24 - 54 * sc) / (36 * sc))));
    const onStream = [st.p1?.name, st.p2?.name].map(v => String(v || '').trim().toLowerCase()).sort().join('|');
    plGrid.innerHTML = '';
    for (const p of pools) {
      const card = mk('div', 'pl-card ' + p.state);
      const head = mk('div', 'pl-head');
      head.append(mk('b', 'pl-id', p.ident || p.name), mk('span', 'pl-st', p.state === 'done' ? 'DONE' : p.state === 'live' ? 'LIVE' : 'NOT STARTED'));
      const bar = mk('div', 'pl-bar'), fill = mk('i');
      fill.style.width = (p.total ? Math.round(p.done / p.total * 100) : 0) + '%';
      bar.append(fill);
      const list = mk('div', 'pl-rows');
      const row = (tag, text, cls, score) => {
        const r = mk('div', 'pl-row' + (cls ? ' ' + cls : ''));
        r.append(mk('span', 'pl-tag', tag), mk('span', 'pl-n', text));
        if (score) r.append(mk('span', 'pl-s', score));
        list.append(r);
      };
      if (p.state === 'done') {
        p.out.slice(0, lines).forEach((name, i) => row(['1ST', '2ND', '3RD'][i] || (i + 1) + 'TH', name, 'out'));
      } else {
        const sets = [...p.live.map(s => ['live', s]), ...p.next.map(s => ['next', s])].slice(0, lines);
        for (const [kind, s] of sets) {
          const names = s.p.map(q => q.name);
          const stream = kind === 'live' && names.map(x => x.toLowerCase()).sort().join('|') === onStream;
          const sc = kind === 'live' && s.p.every(q => q.score != null) ? s.p.map(q => q.score).join('-') : '';
          row(stream ? 'STREAM' : kind === 'live' ? 'LIVE' : 'NEXT', names.join(' vs '), kind + (stream ? ' stream' : ''), sc);
        }
        if (!sets.length) row('', p.state === 'wait' ? 'Waiting to start' : 'Waiting for players', 'idle');
      }
      card.append(head, bar, list);
      plGrid.append(card);
    }
    if (!PL.built) { PL.built = true; if (performance.now() - introAt > 2500) poolsIntro(0); }
  }
  function poolsIntro(delay) {
    $$('.pl-card', bkMain).forEach((c, i) => A(c, [{ transform: 'translateY(40px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 550, delay: delay + 450 + i * 60, easing: E.out }));
  }
  function bracketIntro(delay) {
    $$('.bk-col, .bk-tbl', bkMain).forEach((c, i) => A(c, [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: delay + 500 + i * 90, easing: E.out }));
    $$('.bk-label', bkMain).forEach((c, i) => A(c, [{ transform: 'translateX(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, delay: delay + 400 + i * 200, easing: E.back }));
  }


  // player photo in the portrait frame (falls back to the camera hole / initial)
  function setPhoto(p, url, animate) {
    const img = S[p].photo; if (!img) return;
    url = url || '';
    if (img._u === url) return; img._u = url;
    const cam = S[p].cam;
    if (!url) { cam.classList.remove('has-photo'); img.removeAttribute('src'); return; }
    img.onload = () => {
      cam.classList.add('has-photo');
      if (animate) A(img, [{ clipPath: p === 'p1' ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)', filter: 'brightness(3)' }, { clipPath: 'inset(0 0 0 0)', filter: 'none' }], { duration: 650, easing: E.out });
    };
    img.onerror = () => cam.classList.remove('has-photo');
    img.src = url;
  }

  // chat on stream: one message at a time, until its time is up
  let cmId = 0, cmT = 0;
  const IN_EDITOR = /[?&]edit\b/.test(location.search);
  function renderChatMsg(c) {
    const box = $('.cm'); if (!box) return;
    if (IN_EDITOR) c = { id: 1, until: Date.now() + 864e5, platform: 'twitch', author: 'viewer_42', text: 'A chat message picked with Alt+click shows here' };
    const on = !!(c && c.text && c.until > Date.now());
    if (!on) { clearTimeout(cmT); if (!box.hidden && cmId) { A(box, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(20px)' }], { duration: 300, fill: 'forwards' }); cmT = setTimeout(() => { if (!cmId) { box.getAnimations().forEach(x => x.cancel()); box.hidden = true; } }, 320); } cmId = 0; return; }
    clearTimeout(cmT); cmT = setTimeout(() => renderChatMsg(prev && prev.chatmsg), Math.max(0, c.until - Date.now()) + 50);
    if (c.id === cmId) return; cmId = c.id;
    $('.cm-a', box).textContent = c.author || ''; $('.cm-a', box).style.color = c.color || '';
    $('.cm-m', box).textContent = c.text;
    box.dataset.pf = c.platform || '';
    $('.cm-pf', box).textContent = { twitch: 'TWITCH', youtube: 'YOUTUBE', kick: 'KICK' }[c.platform] || 'CHAT';
    box.hidden = false;
    A(box, [{ transform: 'translateY(30px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, easing: E.back });
  }
  // now playing (Spotify): slides in when the song changes, hides when paused
  let npKey = null;
  function renderMusic(m, first) {
    const np = $('.np'); if (!np) return;
    if (IN_EDITOR) m = { on: true, playing: true, artist: 'Artist', title: 'Song title', cover: m.cover, art: '' };
    const show = !!(m.on && m.playing && m.title && SCENE === 'break');
    const key = show ? m.artist + '|' + m.title + '|' + (m.cover !== false ? m.art || '' : '') : '';
    if (key === npKey) return; npKey = key;
    if (!show) { np.hidden = true; return; }
    $('.np-t', np).textContent = m.title; $('.np-a', np).textContent = m.artist;
    const img = $('.np-art', np), art = m.cover !== false && m.art ? m.art : '';
    img.hidden = !art; if (art && img.getAttribute('src') !== art) img.src = art;
    const was = np.hidden; np.hidden = false;
    if (!first && was) A(np, [{ transform: 'translateY(-30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: E.back });
    else if (!first) A($('.np-txt', np), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 450 });
  }
  // Starting soon countdown (st.soon.at: when it starts, ms)
  let soonAt = 0;
  if (SOON) {
    const clk = $('.soon-t'), lbl = $('.soon-l'), box = $('.soon-clock');
    let last = '';
    setInterval(() => {
      const left = soonAt ? Math.ceil((soonAt - Date.now()) / 1000) : null;
      const t = left == null ? '' : left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'NOW';
      if (t === last) return; last = t;
      box.hidden = !t; clk.textContent = t;
      lbl.textContent = CD === 'brb' ? (left != null && left <= 0 ? 'BACK' : 'BACK IN') : left != null && left <= 0 ? 'STARTING' : 'STARTS IN';
      box.classList.toggle('now', left != null && left <= 0);
      if (left != null && left <= 10 && left > 0) A(clk, [{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 400, easing: E.back });
    }, 250);
  }
  function renderBreak(st, prev, first) {
    const title = SCENE === 'casters' ? (st.castersTitle || 'COMMENTARY') : SCENE === 'playcam' ? (st.playcamTitle || 'PLAYER CAM') : SCENE === 'replay' ? (st.replayTitle || 'INSTANT REPLAY') : SCENE === 'bracket' ? (st.bracketTitle || 'BRACKET') : SCENE === 'pools' ? (st.poolsTitle || 'POOLS') : CD === 'brb' ? (st.brbTitle || 'BE RIGHT BACK') : SOON ? (st.soonTitle || 'STARTING SOON') : st.status;
    setText($('.status-text', brk), title, { animate: !first });
    if (SOON) soonAt = Number(st[CD] && st[CD].at) || 0;
    renderMusic(st.music || {}, first);
    setText($('.b-event', brk), st.event, { animate: !first });
    const words = `${st.event || ''} • `.repeat(4);
    $$('.bg-words span', brk).forEach(sp => { sp.textContent = words; });
    const cs = $('.b-casters', brk);
    cs.classList.toggle('empty', !st.casters);
    setText($('.casters-text', brk), st.casters, { animate: !first, autoWidth: true });
    setTicker(st.ticker);
    brk.classList.toggle('no-cams', SCENE === 'break' && !(st.brk && st.brk.cams));
    if (SCENE === 'casters') renderCasters(st, first);
    if (PC) renderPlaycam(st, first);
    if (SCENE === 'replay') {
      $('.rp-slow', brk).hidden = !(st.replay && st.replay.slow);
      // a highlight's caption, slid in when it changes
      const cap = $('.rp-cap', brk), txt = String((st.replay && st.replay.caption) || '').trim();
      if (cap && cap.textContent !== txt) {
        cap.textContent = txt; cap.hidden = !txt;
        if (txt) A(cap, [{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: E.back });
      }
    }
    if (SCENE === 'bracket') watchBracket(st);
    if (SCENE === 'pools') watchPools(st);
    for (const p of ['p1', 'p2']) setPhoto(p, st[p].photo, !first);
    for (const p of ['p1', 'p2']) S[p].initial.textContent = initials(st[p].name || (p === 'p1' ? 'PLAYER 1' : 'PLAYER 2')).slice(0, 1) || '?';
    const od = $('.b-ondeck', brk);
    od.classList.toggle('empty', !st.ondeck);
    setText($('.ondeck-text', brk), st.ondeck || '', { animate: !first, autoWidth: true });
    if (first) breakIntro();
    else if (st.cmd?.id !== prev.cmd?.id && st.cmd?.name === 'intro') breakIntro();
  }

  // =====================================================================
  //  MAIN RENDER
  // =====================================================================
  let prev = null, GAME = null;
  function render(st) {
    const first = !prev;
    renderChatMsg(st.chatmsg);
    // a custom layout (Style → Custom, layout.js) draws on top of its base style's parts
    const base = window.SLMLayout ? SLMLayout.baseOf(st) : null;
    const want = base || params.get('style') || st.style;
    const style = ['retro', 'pro', 'skate', 'tv70'].includes(want) ? want : 'neon';
    if (style !== STYLE) {
      STYLE = style;
      document.body.classList.toggle('style-retro', style === 'retro');
      document.body.classList.toggle('style-pro', style === 'pro');
      document.body.classList.toggle('style-skate', style === 'skate');
      document.body.classList.toggle('style-tv70', style === 'tv70');
      Object.assign(E, style === 'retro' ? E_PIXEL : E_SMOOTH);
      if (!first) { requestAnimationFrame(refitAll); setTimeout(refitAll, 600); }
      if (document.fonts) document.fonts.ready.then(refitAll);
    }
    // game: per-game in-game layout (body.game-<id>) + its HUD reference frame for previews
    const game = Games.byId(params.get('game') || st.game);
    if (game.id !== GAME) {
      for (const g of Games.GAMES) document.body.classList.toggle('game-' + g.id, g.id === game.id);
      GAME = game.id;
      // the game frame behind previews (?bg) is set by layout.js: a custom layout may bring its own screenshot
      if (!first) { requestAnimationFrame(refitAll); setTimeout(refitAll, 600); }
    }
    applyTheme(st.theme || {});
    const firstTo = Math.ceil((Number(st.bestOf) || 0) / 2);
    for (const p of ['p1', 'p2']) {
      const d = st[p] || {};
      const name = d.name || (p === 'p1' ? 'PLAYER 1' : 'PLAYER 2');
      if (SCENE === 'game') {
        // team tag sits inline before the name: "TEAM | NAME"
        const tagHtml = d.tag === 'W' || d.tag === 'L' ? `<span class="wlt ${d.tag}">[${d.tag}]</span>` : '';
        const html = (d.team ? `<span class="tm">${esc(d.team)}</span><span class="sep">|</span>` : '') + esc(name) + tagHtml + (d.char ? `<span class="ch">${esc(d.char)}</span>` : '');
        setText(S[p].name, JSON.stringify([d.team || '', name, d.tag || '', d.char || '']), { animate: !first, html });
      } else {
        const tagHtml = d.tag === 'W' || d.tag === 'L' ? `<span class="wlt ${d.tag}">[${d.tag}]</span>` : '';
        setText(S[p].name, JSON.stringify([name, d.tag || '']), { animate: !first, html: esc(name) + tagHtml });
        setText(S[p].team, [d.team, d.char, d.pronouns].filter(Boolean).join('  ·  '), { animate: !first });
        S[p].plate.classList.toggle('no-team', !d.team && !d.char && !d.pronouns && !d.country && !d.teamLogo);
        // only a flag (no team): it goes beside the name instead of alone in the row above
        S[p].plate.classList.toggle('flag-only', !!d.country && !d.team && !d.char && !d.pronouns && !d.teamLogo);
      }
      setFlag(S[p].flag, d.country, !first);
      setTeamLogo(S[p].tlogo, d.teamLogo, !first);
      setScore(p, Math.max(0, Number(d.score) || 0), !first);
      setWL(p, d.tag, !first);
      setWinner(p, firstTo > 0 && (Number(d.score) || 0) >= firstTo, !first);
    }
    setText(roundText, SCENE === 'bracket' ? (BK.title || st.round || '') : SCENE === 'pools' ? (PL.title || '') : (st.round || ''), { animate: !first });
    const boText = SCENE === 'bracket' || SCENE === 'pools' ? '' : st.bestOf ? 'BO' + st.bestOf : (SCENE === 'game' ? 'VS' : '');
    if (bo.textContent !== boText) {
      bo.textContent = boText;
      if (!first) A(bo, [{ transform: 'scale(1.6)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: 500, easing: E.back });
    }
    setLogo(st.logo || '', st.event, !first);
    const sc = ['p1', 'p2'].map(p => Number(st[p]?.score) || 0);
    const mp = firstTo > 1 && sc.some(v => v === firstTo - 1) && !sc.some(v => v >= firstTo);
    const center = $('.tp-center', root);
    if (center) {
      const wasMp = center.classList.contains('mp');
      center.classList.toggle('mp', mp);
      if (mp && !wasMp && !first) A(center, [{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 500, easing: E.back });
      const want = mp ? 'MATCH PT' : boText;
      if (bo.textContent !== want) bo.textContent = want;
    }

    if (first || st.cmd?.id !== prev.cmd?.id) {
      if (st.cmd?.name === 'transition' && !first) { transitionAt = performance.now(); introAt = 0; sceneIntro(); } // every overlay replays its intro as the logo leaves
      if (st.cmd?.name === 'intro' || first) introAt = performance.now();
    }
    if (SCENE === 'game') renderGame(st, prev, first);
    else renderBreak(st, prev, first);
    if (window.SLMLayout) SLMLayout.render(st, first);
    prev = st;
  }
  // the layout editor changes the draft without a state change
  window.SLMOverlay = { rerender: () => { if (prev) render(prev); }, intro: () => (SCENE === 'game' ? gameIntro() : breakIntro()) };

  // ---------- replay the intro when the scene goes live in OBS ----------
  // OBS fires obsSourceActiveChanged on browser sources when their scene goes
  // on/off program. Logo transition timeline (transition.js): the screen is
  // covered from ~760 ms, the scene switches at 800 ms, the bands leave from
  // 1300 ms and uncover the screen left to right until ~2050 ms.
  // The in-game HUD is hidden while covered and slides in once the bands are
  // mostly gone (its intro is short: started earlier it would finish unseen);
  // the break screen's long build-up starts as the bands begin to leave.
  const COVERED_AT = 760, INTRO_AT = SCENE === 'game' ? 1750 : 1250;
  let introAt = 0, transitionAt = -1e9, introTimer = 0, hideTimer = 0;
  function sceneIntro() {
    if (!prev) return;                                   // nothing rendered yet: the first render plays it
    const now = performance.now();
    if (now - introAt < 1500) return;                    // just played (page load or the Replay button)
    const since = now - transitionAt, inTransition = since < 2500;
    clearTimeout(introTimer); clearTimeout(hideTimer);
    if (inTransition) hideTimer = setTimeout(() => { stage.style.visibility = 'hidden'; }, Math.max(0, COVERED_AT - since));
    introTimer = setTimeout(() => {
      clearTimeout(hideTimer); stage.style.visibility = '';
      introAt = performance.now();
      if (SCENE === 'game') gameIntro(); else breakIntro();
    }, inTransition ? Math.max(0, INTRO_AT - since) : 0);
  }
  addEventListener('obsSourceActiveChanged', e => { if (e.detail?.active) sceneIntro(); });

  // The page may (re)load while the logo transition covers the screen (OBS
  // "Refresh browser when scene becomes active" / "Shutdown source when not
  // visible"): then hold the first render until the same moment, so the
  // intro is seen from the start. cmd.id is the panel's clock.
  let held = false;
  const onState = st => {
    if (!prev) {
      if (held) return;
      const age = st.cmd?.name === 'transition' ? Date.now() - Number(st.cmd.id) : Infinity;
      if (age >= 0 && age < INTRO_AT) {
        held = true; stage.style.visibility = 'hidden';
        setTimeout(() => { stage.style.visibility = ''; held = false; render(Sync.state); }, INTRO_AT - age);
        return;
      }
    }
    render(st);
  };
  Sync.on(onState);
  // the first state can arrive while the page is still loading its scripts: draw it now
  if (Sync.ready && !prev) onState(Sync.state);
})();
