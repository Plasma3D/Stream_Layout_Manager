// Chat message and Now playing are layout parts: they stay in layouts made before them, can be moved
// and hidden, also in blank layouts, and show in the layout editor with a sample.
const { attach } = require('../lib');
module.exports = {
  name: 'Layout editor: chat + now playing',
  async run(t) {
    const { P, app } = t;
    const GAME = ['p1', 'p2', 'center', 'bottom', 'cornerL', 'cornerR'].map(part => ({ id: 'g-' + part, type: 'builtin', part, name: part, dx: 0, dy: 0, scale: 1 }));
    const put = L => P.ev(`fetch('/api/layouts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(L))} }).then(() => Sync.update({ style: 'custom', customLayout: ${JSON.stringify(L)} }), 1)`);
    const say = () => P.ev(`Sync.update({ chatmsg: { platform: 'twitch', author: 'viewer_42', text: 'GG', color: '', id: Date.now(), until: Date.now() + 60000 } }), 1`);
    const card = () => t.inOverlay(`(() => { const c = d.querySelector('.cm'); return c.hidden ? 'hidden' : getComputedStyle(c).visibility + ' ' + (c.style.translate || '-'); })()`);
    await t.overlay(''); await t.wait(1500);
    // a layout saved before 2.3 (no chat part)
    await put({ id: 'old', name: 'Old layout', base: 'neon', blocks: GAME, screens: {}, fonts: [] }); await say(); await t.wait(1500);
    t.check('old layouts still show the chat card', (await card()) === 'visible -', await card());
    await put({ id: 'old', name: 'Old layout', base: 'neon', blocks: [...GAME, { id: 'c', type: 'builtin', part: 'chat', name: 'Chat message', dx: 300, dy: -100, scale: 1 }], screens: {}, fonts: [] }); await t.wait(800);
    t.check('moved in the editor → moved on stream', (await card()) === 'visible 300px -100px', await card());
    await put({ id: 'blank', name: 'Blank', base: 'none', blocks: [], screens: {}, fonts: [] }); await t.wait(800);
    t.check('blank layouts show it too', (await card()).startsWith('visible'), await card());
    await put({ id: 'blank', name: 'Blank', base: 'none', blocks: [{ id: 'c', type: 'builtin', part: 'chat', name: 'Chat message', dx: 0, dy: 0, scale: 1, hidden: true }], screens: {}, fonts: [] }); await t.wait(800);
    t.check('hidden in the editor → not on stream', (await card()).startsWith('hidden'), await card());
    // the editor
    await P.ev(`window.open('editor.html?id=old', 'slm-editor'), 1`);
    const E = await attach(await app.find(/editor\.html/));
    try {
      const layers = () => E.ev(`[...document.querySelectorAll('#layers .nm')].map(n => n.textContent)`);
      await E.waitFor(`document.querySelectorAll('#layers .nm').length > 3`, 10000);
      t.check('In-game: Chat message is in Layers', (await layers()).includes('Chat message'), await layers());
      await E.ev(`[...document.querySelectorAll('#screenTabs button')].find(b => /^Break/.test(b.textContent)).click(), 1`);
      await E.waitFor(`[...document.querySelectorAll('#layers .nm')].some(n => /Now playing/.test(n.textContent))`, 10000);
      const l = await layers();
      t.check('Break: Now playing and Chat message in Layers', l.includes('Now playing (Spotify)') && l.includes('Chat message'), l);
      await t.wait(1500);
      const sz = await E.ev(`(() => { const d = document.querySelector('#frame').contentDocument, r = e => { const x = d.querySelector(e).getBoundingClientRect(); return Math.round(x.width) + 'x' + Math.round(x.height); }; return r('.np') + ' ' + r('.cm'); })()`);
      t.check('editor shows samples to place them', !/^0x|\s0x/.test(sz), sz);
      await E.shot('editor-break-cards.png');
      t.check('no errors in the editor', !E.errs.length, E.errs);
    } finally {
      E.close();
      const w = await app.find(/editor\.html/).catch(() => null); if (w) await fetch(`http://127.0.0.1:${app.dbg}/json/close/${w.id}`);
    }
    await P.ev(`Sync.update({ style: 'neon', customLayout: null, chatmsg: { until: 0 } }), 1`);
  },
};
