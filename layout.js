/* Custom layouts (Style → Custom): blocks placed on the overlay's 1920 × 1080 screens.
   A layout = { id, name, base, ref, fonts, blocks, screens }
     base     the built-in style whose parts it keeps (name plates, round, break screen...), or 'none'
     ref      game screenshot shown behind the in-game screen in the editor and previews ('' = the game's own, 'none' = none)
     fonts    uploaded fonts: [{ name, src }]
     blocks   the in-game screen; screens.break / casters / playcam / replay / bracket / pools the others
              (a screen that was never edited shows its built-in parts as they are)
   Block types (drawn in order, later = on top):
     builtin  a part of the base style, moved (dx, dy) / scaled / hidden; keeps its own animations
     text     a match field (P1 name, round…) or your own text
     image    your picture, or a linked one (event logo, team logo, photo, flag)
     shape    a box / bar with colour, gradient, border, skew
     score    a player's score as a number or as dots
   Every block: show (when it is visible), anim / delay / dur (entry animation), pulse (on change),
   mirror (a P1 block draws a flipped P2 copy too), layer (front / behind the built-in parts).
   The live layout is in the shared state (st.customLayout), so every overlay, preview and phone sees it.
   The editor (editor.html) loads overlay.html?edit and sends its draft with SLMLayout.setDraft(). */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const EDIT = params.has('edit');
  const SNAP = params.get('snap') === '1';
  const SOON = ['soon', 'brb'].includes(params.get('scene')); // Starting soon / Be right back: the break screen, its own title
  const BRB = params.get('scene') === 'brb';
  const SCENE = SOON ? 'break' : ['break', 'casters', 'bracket', 'pools', 'playcam', 'replay', 'custom'].includes(params.get('scene')) ? params.get('scene') : 'game';
  const SCREEN_ID = String(params.get('screen') || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40); // custom screen (layout.extra)
  const SHOW_REF = params.has('bg') || EDIT;
  const stage = document.getElementById('stage');
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  // ---------- built-in parts of each screen ----------
  const HEAD = {
    bg: { sel: '#break > .bg', name: 'Background' },
    brand: { sel: '.b-brand', name: 'Logo + tournament name' },
    status: { sel: '.b-status', name: 'Screen title' },
    round: { sel: '.b-round', name: 'Round / BO' },
  };
  const TICKER = { ticker: { sel: '.b-ticker', name: 'Ticker' } };
  const CAM = { cam: { sel: '.c-main > .c-cam', name: 'Camera frame' } };
  // live cards: shown only when there is something (a chat message, a song); extra = also in blank layouts
  const CHAT = { chat: { sel: '.cm', name: 'Chat message', extra: true } };
  const NP = { np: { sel: '.np', name: 'Now playing (Spotify)', extra: true } };
  const SCREENS = {
    game: { name: 'In-game', parts: {
      p1: { sel: '#top .tp.p1', name: 'P1 name + score' },
      p2: { sel: '#top .tp.p2', name: 'P2 name + score' },
      center: { sel: '#top .tp-center', name: 'Round / BO' },
      bottom: { sel: '#bottom', name: 'Bottom bar (logo · event)' },
      cornerL: { sel: '.corner-info.cl', name: 'Commentators corner' },
      cornerR: { sel: '.corner-info.cr', name: 'Social corner' }, ...CHAT,
    } },
    break: { name: 'Break', parts: { ...HEAD,
      p1: { sel: '.b-player.p1', name: 'P1 photo + name' },
      p2: { sel: '.b-player.p2', name: 'P2 photo + name' },
      vs: { sel: '.b-vs', measure: '.b-vs .vs-text', name: 'VS' },
      casters: { sel: '#break > .b-casters', name: 'Commentators' },
      ondeck: { sel: '.b-ondeck', name: 'After that' }, ...TICKER, ...NP, ...CHAT } },
    casters: { name: 'Commentary', parts: { ...HEAD, ...CAM,
      c1: { sel: '.c-names .c1', name: 'Commentator 1' },
      c2: { sel: '.c-names .c2', name: 'Commentator 2' }, ...TICKER, ...CHAT } },
    playcam: { name: 'Play cam', parts: { ...HEAD, ...CAM, names: { sel: '.c-names .pc-name', name: 'Players + score' }, ...TICKER, ...CHAT } },
    replay: { name: 'Replay', parts: { ...HEAD, ...CAM, names: { sel: '.c-names .pc-name', name: 'Players + score' }, ...TICKER, ...CHAT } },
    bracket: { name: 'Bracket', parts: { ...HEAD, bracket: { sel: '.bk-main', name: 'Bracket' }, ...TICKER, ...CHAT } },
    pools: { name: 'Pools', parts: { ...HEAD, bracket: { sel: '.bk-main', name: 'Pools' }, ...TICKER, ...CHAT } },
    custom: { name: 'My screen', parts: {} }, // screens added in the editor: blocks only
  };
  const PARTS = SCREENS[SCENE].parts;
  const BASES = ['neon', 'retro', 'pro', 'skate', 'tv70', 'none'];
  const FONTS = ['Saira Condensed', 'Barlow Condensed', 'Barlow', 'Anton', 'Rubik Mono One', 'Press Start 2P', 'Permanent Marker', 'Sedgwick Ave Display', 'Segoe UI', 'Arial', 'Impact', 'Georgia'];
  const TEXT_BINDS = {
    'p1.name': 'P1 name', 'p1.team': 'P1 team', 'p1.nameTeam': 'P1 team | name', 'p1.pronouns': 'P1 pronouns', 'p1.score': 'P1 score', 'p1.tag': 'P1 [W]/[L]',
    'p2.name': 'P2 name', 'p2.team': 'P2 team', 'p2.nameTeam': 'P2 team | name', 'p2.pronouns': 'P2 pronouns', 'p2.score': 'P2 score', 'p2.tag': 'P2 [W]/[L]',
    round: 'Round', bestOf: 'Best of (BO3)', event: 'Tournament name', title: 'Screen title (UP NEXT, COMMENTARY…)',
    casters: 'Commentators (both)', caster1: 'Commentator 1', caster2: 'Commentator 2', social: 'Social', ondeck: 'After that', ticker: 'Ticker text',
    custom: 'My own text',
  };
  const IMAGE_BINDS = {
    custom: 'My picture', logo: 'Event logo',
    'p1.teamLogo': 'P1 team logo', 'p1.photo': 'P1 photo', 'p1.flag': 'P1 flag',
    'p2.teamLogo': 'P2 team logo', 'p2.photo': 'P2 photo', 'p2.flag': 'P2 flag',
  };
  const SHOWS = {
    always: 'Always', board: 'Only while the scoreboard is on',
    matchPoint: 'At match point', setOver: 'When the set is won',
    p1Win: 'When P1 wins the set', p2Win: 'When P2 wins the set',
    p1W: 'When P1 is [W]', p1L: 'When P1 is [L]', p2W: 'When P2 is [W]', p2L: 'When P2 is [L]',
    casters: 'When commentators are set', social: 'When social is set', team1: 'When P1 has a team', team2: 'When P2 has a team',
  };
  const ANIMS = {
    none: 'None', fade: 'Fade in', 'slide-left': 'Slide in from the left', 'slide-right': 'Slide in from the right',
    'slide-up': 'Slide up', 'slide-down': 'Slide down', zoom: 'Zoom in', pop: 'Pop', wipe: 'Wipe (left to right)',
  };
  const EASE = 'cubic-bezier(.16,1,.3,1)';
  function frames(a) {
    switch (a) {
      case 'fade': return [{ opacity: 0 }, { opacity: 1 }];
      case 'slide-left': return [{ translate: '-160px 0', opacity: 0 }, { translate: '0 0', opacity: 1 }];
      case 'slide-right': return [{ translate: '160px 0', opacity: 0 }, { translate: '0 0', opacity: 1 }];
      case 'slide-up': return [{ translate: '0 100px', opacity: 0 }, { translate: '0 0', opacity: 1 }];
      case 'slide-down': return [{ translate: '0 -100px', opacity: 0 }, { translate: '0 0', opacity: 1 }];
      case 'zoom': return [{ scale: '.5', opacity: 0 }, { scale: '1', opacity: 1 }];
      case 'pop': return [{ scale: '1.8', opacity: 0 }, { scale: '.94', opacity: 1, offset: 0.65 }, { scale: '1' }];
      case 'wipe': return [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }];
    }
    return null;
  }

  // ---------- safe values (layouts can be shared, so nothing in them runs or loads from odd places) ----------
  const num = (v, d, lo = -1e5, hi = 1e5) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  function color(c) {
    if (c === 'p1' || c === 'p2' || c === 'accent') return `var(--${c})`;
    return /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c || '') ? c : '';
  }
  function safeUrl(u) {
    u = String(u || '');
    if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(u)) return u; // file mode (no server)
    return /^(\/?uploads\/|\/?assets\/|https:\/\/flagcdn\.com\/)[\w\-./%]+$/.test(u) ? u : '';
  }
  const fontName = n => String(n || '').replace(/[^\w \-]/g, '').trim().slice(0, 40);
  const fontUrl = u => (/^\/?uploads\/[\w\-.]+\.(ttf|otf|woff2?)$/i.test(String(u || '')) ? String(u) : '');
  let ownFonts = new Set();
  const font = f => (FONTS.includes(f) || ownFonts.has(f) ? `"${f}", "Saira Condensed", sans-serif` : '"Saira Condensed", sans-serif');
  const loadedFonts = new Map();
  function loadFonts(list) {
    ownFonts = new Set();
    for (const f of Array.isArray(list) ? list : []) {
      const name = fontName(f && f.name), src = fontUrl(f && f.src);
      if (!name || !src) continue;
      ownFonts.add(name);
      if (loadedFonts.get(name) === src || !window.FontFace) continue;
      loadedFonts.set(name, src);
      const ff = new FontFace(name, `url("${src}")`);
      ff.load().then(x => { document.fonts.add(x); refit(); }).catch(() => { });
    }
  }

  // ---------- data ----------
  const firstTo = st => Math.ceil((Number(st.bestOf) || 0) / 2);
  function screenTitle(st) {
    return SCENE === 'casters' ? (st.castersTitle || 'COMMENTARY') : SCENE === 'playcam' ? (st.playcamTitle || 'PLAYER CAM')
      : SCENE === 'replay' ? (st.replayTitle || 'INSTANT REPLAY') : SCENE === 'bracket' ? (st.bracketTitle || 'BRACKET')
      : SCENE === 'pools' ? (st.poolsTitle || 'POOLS') : SCENE === 'custom' ? String((extraOf(L) || {}).name || '').toUpperCase() : BRB ? (st.brbTitle || 'BE RIGHT BACK') : SOON ? (st.soonTitle || 'STARTING SOON') : (st.status || '');
  }
  function textOf(st, b) {
    const bind = b.bind || 'custom';
    if (bind === 'custom') return String(b.text || '');
    if (bind === 'bestOf') return st.bestOf ? 'BO' + st.bestOf : '';
    if (bind === 'title') return screenTitle(st);
    if (bind === 'ticker') return String(st.ticker || '').split('|').map(s => s.trim()).filter(Boolean).join('   •   ');
    const m = /^(p1|p2)\.(\w+)$/.exec(bind);
    if (m) {
      const d = st[m[1]] || {};
      const name = d.name || (m[1] === 'p1' ? 'PLAYER 1' : 'PLAYER 2');
      if (m[2] === 'name') return name;
      if (m[2] === 'nameTeam') return d.team ? `${d.team} | ${name}` : name;
      if (m[2] === 'tag') return d.tag === 'W' || d.tag === 'L' ? `[${d.tag}]` : '';
      if (m[2] === 'score') return String(Math.max(0, Number(d.score) || 0));
      return String(d[m[2]] || '');
    }
    return String(st[bind] || '');
  }
  function imageOf(st, b) {
    const bind = b.bind || 'custom';
    if (bind === 'custom') return safeUrl(b.src);
    if (bind === 'logo') return safeUrl(st.logo);
    const m = /^(p1|p2)\.(teamLogo|photo|flag)$/.exec(bind);
    if (!m) return '';
    const d = st[m[1]] || {};
    if (m[2] === 'flag') { const cc = String(d.country || '').toLowerCase(); return /^[a-z]{2}(-[a-z]{2,3})?$/.test(cc) ? `https://flagcdn.com/${cc}.svg` : ''; }
    return safeUrl(d[m[2]]);
  }
  function shows(st, b) {
    const sc = ['p1', 'p2'].map(p => Number(st[p] && st[p].score) || 0), ft = firstTo(st);
    const won = p => ft > 0 && sc[p === 'p1' ? 0 : 1] >= ft;
    switch (b.show) {
      case 'board': return EDIT || !st.board || st.board.show !== false;
      case 'matchPoint': return ft > 1 && sc.some(v => v === ft - 1) && !sc.some(v => v >= ft);
      case 'setOver': return won('p1') || won('p2');
      case 'p1Win': return won('p1');
      case 'p2Win': return won('p2');
      case 'p1W': return (st.p1 || {}).tag === 'W';
      case 'p1L': return (st.p1 || {}).tag === 'L';
      case 'p2W': return (st.p2 || {}).tag === 'W';
      case 'p2L': return (st.p2 || {}).tag === 'L';
      case 'casters': return !!st.casters;
      case 'social': return !!st.social;
      case 'team1': return !!(st.p1 || {}).team;
      case 'team2': return !!(st.p2 || {}).team;
    }
    return true;
  }

  // ---------- mirror: a P1 block also draws a flipped P2 copy ----------
  const swapSide = v => (v === 'p1' ? 'p2' : v === 'p2' ? 'p1' : typeof v === 'string' ? v.replace(/^p([12])\./, (m, d) => `p${d === '1' ? 2 : 1}.`) : v);
  function mirrorOf(b) {
    const m = { ...b, id: b.id + '~m', mirrorOf: b.id, mirror: false, name: (b.name || '') + ' (P2 mirror)' };
    m.x = 1920 - num(b.x, 0) - num(b.w, 100, 1);
    m.rot = -num(b.rot, 0); if (b.type === 'shape') m.skew = -num(b.skew, 0);
    if (b.fill2) m.angle = 360 - num(b.angle, 90);
    if (b.align === 'left') m.align = 'right'; else if (b.align === 'right') m.align = 'left';
    m.dir = b.dir === 'rtl' ? 'ltr' : 'rtl';
    if (b.anim === 'slide-left') m.anim = 'slide-right'; else if (b.anim === 'slide-right') m.anim = 'slide-left';
    for (const k of ['bind', 'color', 'fill', 'fill2', 'borderColor', 'strokeColor', 'onColor', 'offColor', 'side']) if (b[k]) m[k] = k === 'side' ? (b.side === 'p2' ? 'p1' : 'p2') : swapSide(b[k]);
    const sw = { p1W: 'p2W', p1L: 'p2L', p1Win: 'p2Win', team1: 'team2', p2W: 'p1W', p2L: 'p1L', p2Win: 'p1Win', team2: 'team1' };
    if (sw[b.show]) m.show = sw[b.show];
    if (b.flipImg) m.flipX = true;
    return m;
  }
  function expand(blocks) {
    const out = [];
    for (const b of blocks || []) { if (!isObj(b)) continue; out.push(b); if (b.mirror && b.type !== 'builtin') out.push(mirrorOf(b)); }
    return out;
  }

  // ---------- active layout ----------
  let draft = null;
  // in the editor: start from the layout being edited, before the first render (else the plain style flashes on screen changes)
  if (EDIT) { try { const d = window.parent !== window && window.parent.SLMEditor && window.parent.SLMEditor.draft(); if (isObj(d) && Array.isArray(d.blocks)) draft = d; } catch { } }
  function liveLayout(st) {
    if (EDIT) return draft;
    const want = params.get('style') || (st && st.style);
    return want === 'custom' && st && isObj(st.customLayout) && Array.isArray(st.customLayout.blocks) ? st.customLayout : null;
  }
  function defaultBlocks(base, scene) {
    return Object.entries(SCREENS[scene].parts).filter(([, p]) => base !== 'none' || p.extra).map(([part, p]) => ({ id: scene + '-' + part, type: 'builtin', part, name: p.name, dx: 0, dy: 0, scale: 1 }));
  }
  const extraOf = L => (L && Array.isArray(L.extra) ? L.extra.find(x => isObj(x) && x.id === SCREEN_ID) : null);
  function blocksOf(L, scene = SCENE) {
    if (!L) return null;
    if (scene === 'game') return L.blocks;
    if (scene === 'custom') { const x = extraOf(L); return x && Array.isArray(x.blocks) ? x.blocks : []; }
    const s = isObj(L.screens) && Array.isArray(L.screens[scene]) ? L.screens[scene] : null;
    return s || defaultBlocks(L.base, scene);
  }
  // overlay.js asks which built-in style to draw: the layout's base
  function baseOf(st) {
    const L = liveLayout(st);
    return L ? (BASES.includes(L.base) ? L.base : 'neon') : null;
  }

  // ---------- render ----------
  const front = document.createElement('div'); front.id = 'customFront'; front.className = 'custom-layer';
  const back = document.createElement('div'); back.id = 'customBack'; back.className = 'custom-layer';
  stage.prepend(back); stage.append(front);
  const css = document.createElement('style');
  css.textContent = `
    .custom-layer { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; pointer-events: none; }
    #customFront { z-index: 50; }
    .cb { position: absolute; box-sizing: border-box; transition: opacity .35s ease; }
    .cb.off { opacity: 0 !important; }
    .cb-text, .cb-score.num { display: flex; align-items: center; overflow: hidden; white-space: nowrap; }
    .cb-text > span, .cb-score.num > span { display: inline-block; line-height: 1.1; }
    .cb-image img { width: 100%; height: 100%; display: block; }
    .cb-score.pips { display: flex; align-items: center; }
    .cb-score.pips i { flex: none; display: block; border-radius: 50%; background-size: contain; background-repeat: no-repeat; background-position: center; transition: background-color .3s, transform .3s; }
    .cb-score.pips i.on { transform: scale(1.08); }
    body.edit-mode .cb-image.empty { outline: 2px dashed rgba(255,255,255,.35); outline-offset: -2px; background: rgba(255,255,255,.05); }
    body.edit-mode .cb.off { opacity: .25 !important; }
    .cb-ticker { display: flex; align-items: center; overflow: hidden; white-space: nowrap; }
    .tk-track { display: flex; flex: none; animation: slm-tick 20s linear infinite; }
    .tk-run { display: flex; flex: none; align-items: center; }
    .tk-item { padding: 0 .5em; line-height: 1.1; }
    .tk-sep { opacity: .7; padding: 0 .3em; }
    @keyframes slm-tick { from { transform: translateX(0); } to { transform: translateX(-50%); } }
    .cb-video video { width: 100%; height: 100%; display: block; }
    body.edit-mode .cb-video.empty { outline: 2px dashed rgba(255,255,255,.35); outline-offset: -2px; background: rgba(255,255,255,.05); }
  `;
  document.head.append(css);
  if (EDIT) document.body.classList.add('edit-mode');
  // hidden until the first render: the page's own markup is not what the layout shows
  if (EDIT) document.documentElement.style.visibility = 'hidden';

  let builtKey = '', nodes = [], L = null;
  function build(blocks) {
    front.innerHTML = ''; back.innerHTML = ''; nodes = [];
    for (const b of expand(blocks)) {
      if (!['text', 'image', 'shape', 'score', 'ticker', 'clock', 'video'].includes(b.type) || b.hidden) continue;
      const el = document.createElement('div');
      el.className = 'cb cb-' + b.type;
      el.style.left = num(b.x, 0) + 'px'; el.style.top = num(b.y, 0) + 'px';
      el.style.width = num(b.w, 100, 1) + 'px'; el.style.height = num(b.h, 40, 1) + 'px';
      el.style.opacity = num(b.opacity, 1, 0, 1);
      const rot = num(b.rot, 0, -360, 360), skew = b.type === 'shape' ? num(b.skew, 0, -60, 60) : 0;
      if (rot || skew || b.flipX) el.style.transform = `rotate(${rot}deg) skewX(${skew}deg)${b.flipX ? ' scaleX(-1)' : ''}`;
      const n = { b, el };
      if (b.type === 'text' || b.type === 'clock' || b.type === 'ticker' || (b.type === 'score' && b.mode !== 'pips')) {
        if (b.type === 'score') el.classList.add('num');
        if (b.type === 'clock') el.classList.add('cb-text');
        if (b.type === 'ticker') { n.track = document.createElement('div'); n.track.className = 'tk-track'; el.append(n.track); }
        else { n.span = document.createElement('span'); el.append(n.span); }
        const s = el.style;
        s.fontFamily = font(b.font); s.fontSize = num(b.size, 40, 4, 600) + 'px'; s.fontWeight = String(num(b.weight, 700, 100, 900));
        s.color = color(b.color) || '#ffffff';
        s.justifyContent = b.align === 'left' ? 'flex-start' : b.align === 'right' ? 'flex-end' : 'center';
        if (b.italic) s.fontStyle = 'italic';
        if (b.upper) s.textTransform = 'uppercase';
        s.letterSpacing = num(b.spacing, 0, -20, 50) + 'px';
        const sw = num(b.strokeW, 0, 0, 20);
        if (sw) s.webkitTextStroke = `${sw}px ${color(b.strokeColor) || '#000000'}`;
        if (b.shadow) s.textShadow = '0 3px 10px rgba(0,0,0,.65)';
        if (b.glow) s.textShadow = `0 0 18px ${color(b.color) || '#ffffff'}`;
      } else if (b.type === 'video') {
        const v = n.video = document.createElement('video');
        v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.setAttribute('muted', '');
        v.style.objectFit = ['cover', 'fill'].includes(b.fit) ? b.fit : 'cover';
        const src = safeUrl(b.src);
        if (src) { v.src = src; v.playbackRate = num(b.rate, 1, 0.25, 4); v.play().catch(() => { }); }
        else el.classList.add('empty');
        el.style.borderRadius = num(b.radius, 0, 0, 999) + 'px'; el.style.overflow = 'hidden';
        el.append(v);
      } else if (b.type === 'image') {
        n.img = document.createElement('img'); n.img.alt = '';
        n.img.style.objectFit = ['cover', 'fill'].includes(b.fit) ? b.fit : 'contain';
        el.style.borderRadius = num(b.radius, 0, 0, 999) + 'px'; el.style.overflow = 'hidden';
        el.append(n.img);
      } else if (b.type === 'shape') {
        const c1 = color(b.fill), c2 = color(b.fill2);
        el.style.background = c1 && c2 ? `linear-gradient(${num(b.angle, 90, -360, 360)}deg, ${c1}, ${c2})` : c1 || 'transparent';
        el.style.borderRadius = num(b.radius, 0, 0, 999) + 'px';
        const bw = num(b.borderW, 0, 0, 60);
        if (bw) el.style.border = `${bw}px solid ${color(b.borderColor) || '#ffffff'}`;
        if (b.glow) el.style.boxShadow = `0 0 28px ${c1 || '#ffffff'}`;
      } else if (b.type === 'score') {
        el.classList.add('pips');
        el.style.gap = num(b.gap, 10, 0, 200) + 'px';
        el.style.flexDirection = b.dir === 'rtl' ? 'row-reverse' : 'row';
      }
      (b.layer === 'back' ? back : front).append(el);
      nodes.push(n);
    }
  }
  function fit(el, span) {
    span.style.fontSize = '';
    const avail = el.clientWidth, w = span.offsetWidth;
    if (avail && w > avail) span.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * (avail / w) * 0.97) + 'px';
  }
  function refit() { for (const n of nodes) if (n.span) fit(n.el, n.span); }
  if (document.fonts) document.fonts.ready.then(refit);
  function setText(n, text, animate) {
    if (n.text === text) return false;
    const changed = n.text !== undefined;
    n.text = text; n.span.textContent = text; fit(n.el, n.span);
    if (changed && animate && n.span.animate) n.span.animate([{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: EASE });
    return changed;
  }
  // ---------- clock & ticker ----------
  const two = v => String(v).padStart(2, '0');
  function clockText(b) {
    const now = new Date();
    if (b.mode === 'countdown') {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(b.target || '').trim());
      if (!m) return '--:--';
      const t = new Date(now); t.setHours(Number(m[1]), Number(m[2]), 0, 0);
      let left = Math.round((t - now) / 1000);
      if (left < -12 * 3600) left += 86400; // a time that already passed long ago: tomorrow
      if (left <= 0) return String(b.doneText || '00:00');
      const h = Math.floor(left / 3600), mm = Math.floor((left % 3600) / 60), ss = left % 60;
      return (h ? h + ':' + two(mm) : two(mm)) + ':' + two(ss);
    }
    const h = now.getHours(), mi = two(now.getMinutes());
    return b.h12 ? `${h % 12 || 12}:${mi} ${h < 12 ? 'AM' : 'PM'}` : `${two(h)}:${mi}`;
  }
  setInterval(() => { for (const n of nodes) if (n.b.type === 'clock') setText(n, clockText(n.b), false); }, 1000);
  function setTicker(n, st) {
    const b = n.b, bind = b.bind || 'ticker';
    const raw = bind === 'custom' ? String(b.text || '') : bind === 'ticker' ? String(st.ticker || '') : textOf(st, b);
    const items = raw.split('|').map(x => x.trim()).filter(Boolean);
    const key = items.join('\n') + '|' + n.el.clientWidth;
    if (n.tk === key) return; n.tk = key;
    const tr = n.track; tr.innerHTML = '';
    if (!items.length) return;
    const sep = String(b.sep == null ? '•' : b.sep).slice(0, 4);
    const run = document.createElement('div'); run.className = 'tk-run'; tr.append(run);
    let guard = 0;
    do {
      for (const t of items) {
        const it = document.createElement('span'); it.className = 'tk-item'; it.textContent = t; run.append(it);
        if (sep) { const x = document.createElement('span'); x.className = 'tk-sep'; x.textContent = sep; run.append(x); }
      }
    } while (run.offsetWidth < n.el.clientWidth && ++guard < 30);
    tr.append(run.cloneNode(true));
    tr.style.animationDuration = Math.max(3, run.offsetWidth / num(b.speed, 110, 10, 2000)) + 's';
    if (SNAP) tr.style.animation = 'none';
  }

  function pulse(n) {
    if (SNAP || EDIT || !n.b.pulse || !n.el.animate) return;
    n.el.animate([{ scale: '1' }, { scale: '1.18', filter: 'brightness(1.8)' }, { scale: '1' }], { duration: 520, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  }
  function play(n, extraDelay = 0) {
    const kf = frames(n.b.anim);
    if (!kf || SNAP || !n.el.animate) return;
    n.el.getAnimations().forEach(a => { if (a.id === 'intro') a.cancel(); });
    const a = n.el.animate(kf, { duration: num(n.b.dur, 600, 50, 10000), delay: num(n.b.delay, 0, 0, 20000) + extraDelay, easing: EASE, fill: 'backwards' });
    a.id = 'intro';
  }
  // the scene went live (or the Replay intro button): every block plays its entry animation
  function intro(extraDelay = 0) { for (const n of nodes) if (!n.el.classList.contains('off')) play(n, extraDelay); }

  function applyParts(blocks) {
    for (const [k, p] of Object.entries(PARTS)) {
      const el = document.querySelector(p.sel); if (!el) continue;
      const b = blocks ? blocks.find(x => isObj(x) && x.type === 'builtin' && x.part === k) : null;
      const gone = p.extra ? !!(b && b.hidden) : !!blocks && (L.base === 'none' || !b || b.hidden);
      el.style.translate = b ? `${num(b.dx, 0)}px ${num(b.dy, 0)}px` : '';
      const sc = b ? num(b.scale, 1, 0.1, 6) : 1;
      el.style.scale = sc !== 1 ? String(sc) : '';
      el.style.opacity = b && num(b.opacity, 1, 0, 1) < 1 ? String(num(b.opacity, 1, 0, 1)) : '';
      el.style.visibility = gone ? 'hidden' : '';
    }
  }

  let lastRef, lastFonts = '';
  function render(st, first) {
    if (!st) return;
    L = liveLayout(st);
    const blocks = blocksOf(L);
    const fk = L ? JSON.stringify(L.fonts || []) : '';
    if (fk !== lastFonts) { lastFonts = fk; loadFonts(L && L.fonts); }
    const key = blocks ? JSON.stringify(blocks) + fk : '';
    let rebuilt = false;
    if (key !== builtKey) { builtKey = key; build(blocks); rebuilt = true; }
    applyParts(blocks);
    document.body.classList.toggle('screen-off', !EDIT && !!L && SCENE !== 'custom' && Array.isArray(L.off) && L.off.includes(SCENE));
    // game screenshot behind the in-game screen (editor, and previews with the "Game frame" switch)
    if (SHOW_REF && SCENE === 'game') {
      const own = L && L.ref && L.ref !== 'none' ? safeUrl(L.ref) : '';
      const gameRef = window.Games ? (Games.byId(params.get('game') || st.game).ref || '') : '';
      const ref = L && L.ref === 'none' ? '' : own || gameRef;
      if (ref !== lastRef) {
        lastRef = ref;
        stage.style.backgroundImage = ref ? `url("${ref}")` : '';
        document.body.classList.toggle('bg-ref', !!ref);
      }
    }
    const animate = !rebuilt && !EDIT;
    for (const n of nodes) {
      const b = n.b;
      const on = shows(st, b), wasOff = n.el.classList.contains('off');
      n.el.classList.toggle('off', !on);
      if (on && wasOff && !rebuilt && !EDIT) play(n); // a condition came true: animate in
      if (b.type === 'text') { if (setText(n, textOf(st, b), animate)) pulse(n); }
      else if (b.type === 'clock') setText(n, clockText(b), false);
      else if (b.type === 'ticker') setTicker(n, st);
      else if (b.type === 'image') {
        const u = imageOf(st, b);
        if (n.src !== u) {
          const had = n.src !== undefined; n.src = u;
          if (u) n.img.src = u; else n.img.removeAttribute('src');
          n.img.style.visibility = u ? '' : 'hidden';
          if (had && animate) pulse(n);
        }
        n.el.classList.toggle('empty', !u);
      } else if (b.type === 'score') {
        const side = b.side === 'p2' ? 'p2' : 'p1';
        const sc = Math.max(0, Number(st[side] && st[side].score) || 0);
        if (b.mode !== 'pips') {
          if (setText(n, String(sc), false) && animate && n.span.animate)
            n.span.animate([{ transform: 'scale(1.7)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: 520, easing: 'cubic-bezier(.34,1.56,.64,1)' });
        } else {
          const count = num(b.count, 0, 0, 20) || firstTo(st) || 2;
          if (n.count !== count) {
            n.count = count; n.el.innerHTML = '';
            const size = Math.min(num(b.h, 40, 1), 400);
            for (let i = 0; i < count; i++) { const d = document.createElement('i'); d.style.width = d.style.height = size + 'px'; n.el.append(d); }
            n.on = undefined;
          }
          if (n.on !== sc) {
            const had = n.on !== undefined; n.on = sc;
            const onImg = safeUrl(b.onSrc), offImg = safeUrl(b.offSrc);
            [...n.el.children].forEach((d, i) => {
              const lit = i < sc;
              d.classList.toggle('on', lit);
              const img = lit ? onImg : offImg;
              d.style.backgroundImage = img ? `url("${img}")` : '';
              d.style.backgroundColor = img ? 'transparent' : (lit ? color(b.onColor) || 'var(--accent)' : color(b.offColor) || 'rgba(255,255,255,.18)');
              d.style.borderRadius = b.square ? '3px' : '50%';
            });
            if (had && animate) pulse(n);
          }
        }
      }
    }
    if (rebuilt && first && !EDIT) intro();
    if (EDIT) document.documentElement.style.visibility = '';
  }

  // ---------- editor bridge ----------
  // where every block sits (stage pixels): built-in parts are measured on the page
  function rects() {
    const sr = stage.getBoundingClientRect(), s = sr.width / 1920 || 1, out = {};
    for (const [k, p] of Object.entries(PARTS)) {
      const el = document.querySelector(p.measure || p.sel); if (!el) continue;
      const r = el.getBoundingClientRect();
      out['builtin:' + k] = { x: (r.left - sr.left) / s, y: (r.top - sr.top) / s, w: r.width / s, h: r.height / s };
    }
    return out;
  }
  function setDraft(d) {
    draft = isObj(d) && Array.isArray(d.blocks) ? d : null;
    if (window.SLMOverlay) window.SLMOverlay.rerender(); else render(window.Sync && Sync.state, false);
  }
  function previewIntro() { if (window.SLMOverlay && SLMOverlay.intro) SLMOverlay.intro(); else intro(); }

  window.SLMLayout = {
    active: st => !!liveLayout(st), baseOf, render, rects, setDraft, intro, previewIntro, expand, defaultBlocks, blocksOf,
    SCREENS, PARTS, SCENE, BASES, FONTS, TEXT_BINDS, IMAGE_BINDS, SHOWS, ANIMS, safeUrl, fontName, EDIT,
  };
})();
