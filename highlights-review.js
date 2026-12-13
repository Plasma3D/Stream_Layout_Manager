/* Highlights review (OBS tab → ▶ Highlights): before they go on stream, preview each saved
   highlight, trim it (in / out), set its speed and a caption, drag to reorder, take clips out.
   Nothing is cut: the files stay whole in the set's folder; playback jumps to the in point
   and moves on at the out point (autoscore-ui.js).
   Edits go to a draft: Apply keeps them, Discard throws them away. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const H = () => window.SF6Actions.highlights;
  const box = $('#hlEd'), vid = $('#hlVid'), noPrev = $('#hlNoPrev'), trim = $('#hlTrim'), sel = $('#hlSel'),
    hIn = $('#hlIn'), hOut = $('#hlOut'), ph = $('#hlPh'), list = $('#hlList');
  let cur = null, drag = null, raf = 0;
  // the draft: copies of the clips; known = files already in it (so new highlights get added, removed ones stay out)
  let draft = [], known = new Set(), dirty = false;
  const copy = c => ({ ...c });
  const changed = () => { dirty = true; $('#hlEdApply').disabled = false; $('#hlEdDiscard').disabled = false; warn(''); };
  function warn(t) { const w = $('#hlWarn'); w.textContent = t; w.hidden = !t; }
  const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };
  const lenOf = c => (c.outS || c.dur || 0) - (c.inS || 0);
  const speedOf = c => Number(c.speed) || H().speed();

  // ---------- list ----------
  function renderList() {
    const clips = draft;
    list.innerHTML = '';
    clips.forEach((c, i) => {
      const row = document.createElement('div');
      row.className = 'hl-item' + (c === cur ? ' on' : ''); row.draggable = true; row.dataset.i = i;
      const grip = document.createElement('span'); grip.className = 'hl-grip'; grip.textContent = '≡'; grip.title = 'Drag to change the order';
      const name = document.createElement('b'); name.textContent = `${i + 1}  Highlight ${c.n || i + 1}`;
      const len = document.createElement('span'); len.className = 'hl-len';
      const l = lenOf(c); len.textContent = l > 0 ? (l / (speedOf(c) / 100)).toFixed(1) + ' s' : '–';
      const sp = document.createElement('select'); sp.title = 'Speed of this clip';
      for (const [v, t] of [['0', 'Speed above'], ['100', 'Normal'], ['75', '75 %'], ['50', 'Slow mo']]) sp.append(new Option(t, v));
      sp.value = String(c.speed || 0);
      sp.addEventListener('change', () => { c.speed = Number(sp.value); changed(); if (c === cur) vid.playbackRate = speedOf(c) / 100; renderList(); });
      const cap = document.createElement('input'); cap.placeholder = 'Caption (optional)'; cap.maxLength = 60; cap.value = c.caption || '';
      cap.addEventListener('input', () => { c.caption = cap.value; changed(); });
      const x = document.createElement('button'); x.className = 'btn ghost xs'; x.type = 'button'; x.textContent = '✕'; x.title = 'Take it out of the list (the file stays in the set\'s folder)';
      x.addEventListener('click', e => {
        e.stopPropagation();
        draft = draft.filter(o => o !== c); changed();
        if (c === cur) show(draft[0] || null); else renderList();
      });
      for (const el of [sp, cap]) { el.addEventListener('click', e => e.stopPropagation()); el.addEventListener('pointerdown', e => e.stopPropagation()); }
      row.append(grip, name, len, sp, cap, x);
      row.addEventListener('click', () => show(c));
      // drag to reorder
      row.addEventListener('dragstart', e => { row.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
      row.addEventListener('dragend', () => row.classList.remove('drag'));
      row.addEventListener('dragover', e => { e.preventDefault(); row.classList.add('over'); });
      row.addEventListener('dragleave', () => row.classList.remove('over'));
      row.addEventListener('drop', e => {
        e.preventDefault(); row.classList.remove('over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        if (!(from >= 0) || from === i) return;
        const [m] = draft.splice(from, 1); draft.splice(i, 0, m); changed(); renderList();
      });
      list.append(row);
    });
    const total = clips.reduce((n, c) => n + Math.max(0, lenOf(c)) / (speedOf(c) / 100), 0);
    $('#hlTotal').textContent = clips.length ? `${clips.length} clip${clips.length > 1 ? 's' : ''} · ${total.toFixed(1)} s on stream` : '';
  }

  // ---------- preview + trim ----------
  function show(c) {
    cur = c; cancelAnimationFrame(raf);
    renderList();
    noPrev.hidden = true; trim.hidden = false; vid.hidden = false;
    if (!c) { vid.removeAttribute('src'); delete vid.dataset.src; vid.load(); return noPreview('All clips are taken out. Apply to clear the list, or Discard to get them back.'); }
    if (!c.url) return noPreview('No preview: OBS saves the clips on another PC. Order, speed and caption still work.');
    if (vid.dataset.src !== c.url) { vid.dataset.src = c.url; vid.src = c.url; }
    else if (vid.readyState >= 1) ready();
  }
  function noPreview(text) {
    vid.hidden = true; trim.hidden = true; noPrev.hidden = false; noPrev.textContent = text;
    $('#hlInT').textContent = $('#hlOutT').textContent = $('#hlLenT').textContent = '';
  }
  function ready() {
    const c = cur; if (!c) return;
    // some files don't store their length: seek to the end once to learn it
    if (!c.dur && !isFinite(vid.duration)) {
      const learn = () => { if (!isFinite(vid.duration)) return; vid.removeEventListener('durationchange', learn); vid.currentTime = 0; ready(); };
      vid.addEventListener('durationchange', learn); vid.currentTime = 1e9; return;
    }
    if (!c.dur && isFinite(vid.duration)) c.dur = vid.duration;
    if (!c.outS || c.outS > c.dur) c.outS = c.dur;
    vid.playbackRate = speedOf(c) / 100;
    vid.currentTime = c.inS || 0;
    vid.play().catch(() => { });
    drawTrim(); renderList(); loop();
  }
  vid.addEventListener('loadedmetadata', ready);
  vid.addEventListener('error', () => { if (cur && vid.dataset.src === cur.url) noPreview('This clip can\'t be previewed in the app (its video format). It still plays in OBS. For previews, set OBS → Settings → Output → Recording Format to MP4 or Hybrid MP4.'); });
  // play between in and out, over and over
  function loop() {
    cancelAnimationFrame(raf);
    const step = () => {
      const c = cur; if (!c || box.hidden) return;
      if (!drag && c.outS && vid.currentTime >= c.outS - 0.02) { vid.currentTime = c.inS || 0; vid.play().catch(() => { }); }
      if (c.dur) ph.style.left = (vid.currentTime / c.dur * 100) + '%';
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function drawTrim() {
    const c = cur; if (!c || !c.dur) return;
    const a = (c.inS || 0) / c.dur * 100, b = (c.outS || c.dur) / c.dur * 100;
    hIn.style.left = a + '%'; hOut.style.left = b + '%';
    sel.style.left = a + '%'; sel.style.width = (b - a) + '%';
    $('#hlInT').textContent = 'In ' + fmt(c.inS);
    $('#hlOutT').textContent = 'Out ' + fmt(c.outS);
    $('#hlLenT').textContent = fmt(lenOf(c)) + (speedOf(c) < 100 ? ` (${(lenOf(c) / (speedOf(c) / 100)).toFixed(1)} s at ${speedOf(c)} %)` : '');
  }
  const timeAt = e => { const r = trim.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (cur.dur || 0); };
  for (const [h, which] of [[hIn, 'in'], [hOut, 'out']]) h.addEventListener('pointerdown', e => {
    if (!cur || !cur.dur) return;
    e.preventDefault(); e.stopPropagation(); try { h.setPointerCapture(e.pointerId); } catch { } drag = which; vid.pause();
  });
  trim.addEventListener('pointermove', e => {
    if (!drag || !cur) return;
    const t = timeAt(e), c = cur, gap = Math.min(0.5, c.dur / 4);
    if (drag === 'in') c.inS = Math.max(0, Math.min(t, c.outS - gap)); else c.outS = Math.min(c.dur, Math.max(t, c.inS + gap));
    changed();
    vid.currentTime = drag === 'in' ? c.inS : c.outS; // show that frame
    drawTrim();
  });
  const endDrag = () => { if (!drag) return; drag = null; if (cur) { vid.currentTime = cur.inS || 0; vid.play().catch(() => { }); renderList(); } };
  trim.addEventListener('pointerup', endDrag); trim.addEventListener('pointercancel', endDrag);
  // click the bar: watch from there
  trim.addEventListener('pointerdown', e => { if (!cur || !cur.dur || e.target === hIn || e.target === hOut) return; vid.currentTime = Math.max(cur.inS || 0, Math.min(timeAt(e), (cur.outS || cur.dur) - 0.05)); vid.play().catch(() => { }); });
  $('#hlReset').addEventListener('click', () => { if (!cur || !cur.dur) return; cur.inS = 0; cur.outS = cur.dur; changed(); drawTrim(); renderList(); vid.currentTime = 0; });

  // every clip's length, read in the background (for the list and the total)
  function probe(c) {
    if (c.dur || !c.url || c.probing) return;
    c.probing = true;
    const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true;
    const done = () => { v.removeAttribute('src'); v.load(); c.probing = false; };
    const got = () => {
      if (!isFinite(v.duration)) { v.currentTime = 1e9; return; } // no length stored: seek to the end
      if (!c.dur) { c.dur = v.duration; if (!c.outS || c.outS > c.dur) c.outS = c.dur; if (!box.hidden) renderList(); }
      done();
    };
    v.addEventListener('loadedmetadata', got); v.addEventListener('durationchange', () => { if (isFinite(v.duration)) got(); });
    v.addEventListener('error', done);
    v.src = c.url;
  }
  // ---------- open / apply / discard ----------
  function fresh() {
    draft = H().list().map(copy); known = new Set(draft.map(c => c.path)); dirty = false;
    $('#hlEdApply').disabled = true; $('#hlEdDiscard').disabled = true; warn('');
  }
  function open() {
    if (!H().list().length) return;
    $('#hlEdSet').textContent = H().setName();
    fresh(); box.hidden = false;
    show(draft.find(c => cur && c.path === cur.path) || draft[0]);
    draft.forEach(probe);
  }
  function hide() { box.hidden = true; cancelAnimationFrame(raf); vid.pause(); }
  // keep the draft: the clips that play are these copies
  function apply() {
    if (dirty) H().set(draft.map(c => { const o = copy(c); delete o.probing; return o; }));
    dirty = false; hide();
  }
  function discard() { dirty = false; hide(); }
  // ✕ / Esc / outside: only close without asking when nothing changed
  function tryClose() { if (!dirty) return hide(); warn('Unapplied changes: press Apply to keep them or Discard to drop them.'); }
  $('#hlEdApply').addEventListener('click', apply);
  $('#hlEdDiscard').addEventListener('click', discard);
  $('#hlEdX').addEventListener('click', tryClose);
  box.addEventListener('pointerdown', e => { if (e.target === box) tryClose(); });
  document.addEventListener('keydown', e => { if (!box.hidden && e.key === 'Escape') tryClose(); });
  $('#hlEdPlay').addEventListener('click', () => { if (!draft.length) return warn('No clips left to play. Discard to get them back.'); dirty = true; apply(); H().play(); });
  window.SLMReview = {
    open,
    // the highlights are about to play at the set end: what's on screen is what plays
    commit() { if (!box.hidden) apply(); },
    drop() { if (!box.hidden) discard(); },
    // the saved list changed outside the review (a new highlight, Next set, played)
    refresh() {
      if (box.hidden) return;
      const l = H().list();
      if (!l.length) { dirty = false; return hide(); }
      const add = l.filter(c => !known.has(c.path)).map(copy);
      for (const c of add) { known.add(c.path); draft.push(c); probe(c); }
      if (add.length && !draft.includes(cur)) show(draft[0]); else renderList();
    },
  };
})();
