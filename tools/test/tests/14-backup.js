// Export all settings on "PC A" (this app), import on a second app ("PC B") with its own logins.
const fs = require('fs'), path = require('path');
const zip = require('../../../zip.js');
module.exports = {
  name: 'Settings export / import',
  async run(t) {
    const { P, app } = t;
    fs.writeFileSync(path.join(app.data, 'challonge.json'), JSON.stringify({ key: 'A-CG-KEY' }));
    await P.ev(`(async () => {
      const png = await (await fetch('assets/icon.png')).blob();
      const logo = await Sync.upload(new File([png], 'logo.png', { type: 'image/png' }), 'logo');
      Sync.update({ event: 'FIGHT NIGHT 42', logo, ticker: 'Moved PCs!', caster1: 'Ana' });
      await fetch('/api/layouts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'L1', name: 'My layout', base: 'neon', blocks: [{ id: 'b1', type: 'text', text: 'hi', x: 1, y: 2, w: 3, h: 4 }] }) });
      await fetch('/api/presets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'p1', name: 'Weekly', data: { event: 'WEEKLY' } }) });
      const a = JSON.parse(localStorage.getItem('sf6ov:auto') || '{}'); a.pass = 'A-OBS-PASSWORD'; a.rpSpeed = 50; localStorage.setItem('sf6ov:auto', JSON.stringify(a));
      const hk = (await sf6app.getSettings()).hotkeys; hk.global.replay = 'CommandOrControl+Alt+F9'; await sf6app.setSettings({ hotkeys: hk });
      return 1; })()`);
    await t.wait(800);
    await P.ev(`(() => { window.__dl = null; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = { href: this.href, name: this.download }; HTMLAnchorElement.prototype.click = o; } else o.call(this); }; SF6Actions.showTab('settings'); document.querySelector('#bkExport').click(); return 1; })()`);
    const dl = await P.waitFor(`window.__dl`, 10000);
    t.check('Export all settings makes a .zip', dl && /^Stream-Layout-Manager-settings-.*\.zip$/.test(dl.name), dl);
    const b64 = await P.ev(`(async () => { const b = new Uint8Array(await (await fetch(window.__dl.href)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); })()`);
    const buf = Buffer.from(b64, 'base64'), file = path.join(t.TMP, 'settings.zip'); fs.writeFileSync(file, buf);
    const entries = zip.parse(buf), names = entries.map(e => e.name);
    t.check('zip has state, layouts, presets, history, uploads', ['manifest.json', 'state.json', 'layouts.json', 'presets.json', 'history.json'].every(n => names.includes(n)) && names.some(n => /^uploads\//.test(n)), names);
    const all = entries.map(e => e.data.toString('latin1')).join('\n');
    t.check('no logins in the zip', !/A-CG-KEY|A-OBS-PASSWORD|live_SECRET/.test(all) && !names.some(n => /startgg|challonge|phone|twitch/.test(n)));
    // PC B
    const B = await t.startApp({ data: path.join(t.TMP, 'pcB'), port: t.PORT + 1, dbg: app.dbg + 1, seed: d => fs.writeFileSync(path.join(d, 'startgg.json'), JSON.stringify({ token: 'B-TOKEN' })) });
    try {
      const PB = await B.panel();
      await PB.ev(`localStorage.setItem('sf6ov:auto', JSON.stringify({ url: 'ws://127.0.0.1:4455', pass: 'B-OBS-PASSWORD' })), window.confirm = () => true, SF6Actions.showTab('settings'), 1`);
      await PB.setFile('#bkFile', file);
      await t.wait(6000); PB.close();
      const PB2 = await B.panel(); await t.wait(1500);
      const got = JSON.parse(await PB2.ev(`(async () => JSON.stringify({
        event: Sync.state.event, ticker: Sync.state.ticker, caster: Sync.state.caster1,
        logo: (await fetch(Sync.state.logo)).status,
        layouts: (await (await fetch('/api/layouts')).json()).map(l => l.name),
        presets: (await (await fetch('/api/presets')).json()).map(p => p.name),
        profiles: Object.keys(JSON.parse(localStorage.getItem('sf6ov:profiles') || '{}')),
        auto: JSON.parse(localStorage.getItem('sf6ov:auto') || '{}'),
        replayKey: (await sf6app.getSettings()).hotkeys.global.replay }))()`));
      t.check('PC B gets the overlay settings', got.event === 'FIGHT NIGHT 42' && got.ticker === 'Moved PCs!' && got.caster === 'Ana', got);
      t.check('PC B gets the logo file', got.logo === 200, got.logo);
      t.check('PC B gets layouts, presets, saved players', got.layouts.includes('My layout') && got.presets.includes('Weekly') && got.profiles.includes('kalas'), got);
      t.check('PC B gets the OBS tab settings but keeps its own OBS password', got.auto.rpSpeed === 50 && got.auto.pass === 'B-OBS-PASSWORD', got.auto);
      t.check('PC B gets the shortcuts', got.replayKey === 'CommandOrControl+Alt+F9', got.replayKey);
      t.check('PC B keeps its own start.gg login', JSON.parse(fs.readFileSync(path.join(B.data, 'startgg.json'), 'utf8')).token === 'B-TOKEN' && !fs.existsSync(path.join(B.data, 'challonge.json')));
      const errs = PB2.errs; PB2.close();
      t.check('no errors on PC B', !errs.length, errs);
    } finally { B.kill(); }
  },
};
