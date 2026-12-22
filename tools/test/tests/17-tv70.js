// The 70s TV style: the Style button sets it and its colours, every screen draws it, the transition and the editor know it.
const { attach } = require('../lib');
module.exports = {
  name: '70s TV style',
  async run(t) {
    const { P, app } = t;
    await P.ev(`Sync.update({ style: 'neon', customLayout: null }), SF6Actions.showTab('event'), 1`); await t.wait(300);
    await P.ev(`document.querySelector('#styleSeg [data-v="tv70"]').click(), 1`); await t.wait(500);
    const st = JSON.parse(await P.ev(`JSON.stringify({ style: Sync.state.style, theme: Sync.state.theme })`));
    t.check('Style → 70s TV sets the style and its colours', st.style === 'tv70' && st.theme.accent === '#e8a33d', st);
    for (const sc of ['', 'break', 'brb', 'casters', 'playcam', 'replay', 'bracket']) {
      await t.overlay(sc); await t.wait(1500);
      const r = await t.inOverlay(`d.body.classList.contains('style-tv70') + ' ' + getComputedStyle(d.querySelector(${JSON.stringify(sc ? '#break .status-text' : '#top .name')})).fontFamily`);
      t.check(`${sc || 'game'}: drawn in 70s TV (slab type)`, /^true .*Alfa Slab One/.test(r), r);
    }
    await P.shot('tv70-break.png');
    const tr = await P.ev(`(() => { const f = document.createElement('iframe'); f.id = 'tr70'; f.src = 'transition.html'; document.body.append(f); return new Promise(r => f.onload = () => setTimeout(() => r(f.contentDocument.body.className), 1500)); })()`);
    t.check('logo transition uses it', /style-tv70/.test(tr), tr);
    await P.ev(`document.querySelector('#tr70').remove(), 1`);
    await P.ev(`window.open('editor.html', 'slm-editor'), 1`);
    const E = await attach(await app.find(/editor\.html/));
    try {
      const opts = await E.waitFor(`[...document.querySelectorAll('#baseSel option')].map(o => o.textContent).join(',')`, 10000);
      t.check('layout editor offers 70s TV as a base', /70s TV/.test(opts), opts);
    } finally {
      E.close(); const w = await app.find(/editor\.html/).catch(() => null); if (w) await fetch(`http://127.0.0.1:${app.dbg}/json/close/${w.id}`);
    }
    await P.ev(`document.querySelector('#styleSeg [data-v="neon"]').click(), 1`);
  },
};
