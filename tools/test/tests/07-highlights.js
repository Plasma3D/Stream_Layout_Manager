// Highlights: save, review (preview, trim, speed, caption, remove, reorder), Discard / Apply, play in that order.
module.exports = {
  name: 'Highlights review',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    await P.ev(`SF6Actions.showTab('obs'), SF6Actions.highlights.set([]), 1`);
    for (let i = 0; i < 3; i++) { await P.ev(`document.querySelector('#hlBtn').click(), 1`); await P.waitFor(`!document.querySelector('#hlBtn').classList.contains('busy')`, 6000); await t.wait(400); }
    if ((await P.ev(`SF6Actions.highlights.list().length`)) < 3) { await P.ev(`document.querySelector('#hlBtn').click(), 1`); await t.wait(1500); }
    t.check('saves 3 highlights', (await P.ev(`SF6Actions.highlights.list().length`)) === 3, await P.ev(`document.querySelector('#hlCount').textContent`));
    await P.ev(`document.querySelector('#hlPlay').click(), 1`);
    t.check('▶ Highlights opens the review', await P.waitFor(`!document.querySelector('#hlEd').hidden`, 3000));
    const dur = await P.waitFor(`document.querySelector('#hlVid').readyState >= 1 && isFinite(document.querySelector('#hlVid').duration) && document.querySelector('#hlVid').duration`, 10000);
    t.check('previews the clip', dur > 2, dur);
    const rows = () => P.ev(`[...document.querySelectorAll('.hl-item b')].map(b => b.textContent.replace(/\\s+/g, ' ').trim())`);
    const edit = `(() => {
      const tr = document.querySelector('#hlTrim'), r = tr.getBoundingClientRect(), D = document.querySelector('#hlVid').duration;
      const drag = (h, sec) => { const e = document.querySelector(h), hr = e.getBoundingClientRect(), x = r.left + r.width * sec / D, o = x0 => ({ bubbles: true, pointerId: 1, clientX: x0, clientY: r.top + r.height / 2 });
        e.dispatchEvent(new PointerEvent('pointerdown', o(hr.left + hr.width / 2))); tr.dispatchEvent(new PointerEvent('pointermove', o(x))); tr.dispatchEvent(new PointerEvent('pointerup', o(x))); };
      drag('#hlIn', 1.0); drag('#hlOut', 2.5);
      const row2 = document.querySelectorAll('.hl-item')[1], s = row2.querySelector('select'); s.value = '50'; s.dispatchEvent(new Event('change'));
      const c = document.querySelectorAll('.hl-item')[1].querySelector('input'); c.value = 'Kalas Super!'; c.dispatchEvent(new Event('input'));
      document.querySelectorAll('.hl-item')[2].querySelector('button').click();
      return document.querySelector('#hlInT').textContent + ' ' + document.querySelector('#hlOutT').textContent; })()`;
    const tr = await P.ev(edit); await t.wait(300);
    t.check('trim handles set in / out', tr === 'In 0:01.0 Out 0:02.5', tr);
    t.check('✕ takes a clip out of the list', (await rows()).length === 2, await rows());
    await P.ev(`document.querySelector('#hlEdX').click(), 1`); await t.wait(200);
    t.check('✕ with unapplied edits warns instead of closing', await P.ev(`!document.querySelector('#hlEd').hidden && !document.querySelector('#hlWarn').hidden`));
    await P.ev(`document.querySelector('#hlEdDiscard').click(), 1`); await t.wait(200);
    t.check('Discard drops the edits', (await P.ev(`SF6Actions.highlights.list().map(c => (c.inS || 0) + '/' + (c.speed || 0) + '/' + (c.caption || '')).join(',')`)) === '0/0/,0/0/,0/0/');
    await P.ev(`document.querySelector('#hlPlay').click(), 1`); await P.waitFor(`document.querySelector('#hlVid').readyState >= 1`, 8000); await t.wait(500);
    t.check('reopened review has all 3 again', (await rows()).length === 3, await rows());
    await P.ev(edit); await t.wait(200);
    // drag row 2 (Highlight 2) to the top
    await P.ev(`(() => { const r = document.querySelectorAll('.hl-item'), dt = new DataTransfer(); r[1].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); r[0].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); r[0].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); return 1; })()`);
    await P.ev(`document.querySelector('#hlEdApply').click(), 1`); await t.wait(200);
    const kept = await P.ev(`SF6Actions.highlights.list().map(c => 'H' + c.n + (c.inS ? ' in' + c.inS.toFixed(1) : '') + (c.speed ? ' @' + c.speed : '') + (c.caption ? ' ' + c.caption : '')).join(', ')`);
    t.check('Apply keeps order, trim, speed and caption', kept === 'H2 @50 Kalas Super!, H1 in1.0', kept);
    const files = await P.ev(`SF6Actions.highlights.list().map(c => c.path.split(/[\\\\/]/).pop())`);
    const n0 = (await obs.state()).played.length;
    await P.ev(`SF6Actions.highlights.play(), 1`);
    const caps = new Set();
    for (let i = 0; i < 24; i++) { await t.wait(500); caps.add(await P.ev(`Sync.state.replay.caption + (Sync.state.replay.slow ? ' +SLOW' : '')`)); }
    const pl = (await obs.state()).played.slice(n0);
    const order = pl.map(p => p.file ? 'clip' + (files.indexOf(p.file) + 1) + '@' + p.speed : 'seek' + p.seek).join(', ');
    t.check('plays in the applied order with the right speed and trim', order === 'clip1@50, clip2@100, seek1000', order);
    t.check('caption and SLOW MO on the replay screen', caps.has('Kalas Super! +SLOW'), [...caps]);
    t.check('list empties after playing', (await P.ev(`SF6Actions.highlights.list().length`)) === 0);
  },
};
