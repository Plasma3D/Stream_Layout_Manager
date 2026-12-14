// Instant replay: saves the clip, files it in its set's folder, plays it on the replay scene, comes back.
const fs = require('fs'), path = require('path');
module.exports = {
  name: 'Instant replay',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    await P.ev(`SF6Actions.showTab('obs'), 1`);
    if (!(await P.ev(`document.querySelector('#rpScene').value && document.querySelector('#rpInput').value`))) { await P.ev(`document.querySelector('#rpSetup').click(), 1`); await t.wait(3000); }
    t.check('replay scene and clip source picked', await P.ev(`!!(document.querySelector('#rpScene').value && document.querySelector('#rpInput').value)`), await P.ev(`document.querySelector('#rpScene').value + ' / ' + document.querySelector('#rpInput').value`));
    await P.ev(`Sync.update({ event: 'FIGHT NIGHT 42', round: 'WINNERS FINAL', p1: { name: 'Kalas' }, p2: { name: 'Volt' } }), 1`);
    const before = (await obs.state()).sceneLog.length;
    await P.ev(`document.querySelector('#rpBtn').click(), 1`); await t.wait(1500);
    if (!(await obs.state()).played.length) { await P.ev(`document.querySelector('#rpBtn').click(), 1`); } // the first press may only start the replay buffer
    const scene = await P.ev(`document.querySelector('#rpScene').value`);
    const on = await (async () => { for (let i = 0; i < 20; i++) { const s = await obs.state(); if (s.current === scene) return true; await t.wait(250); } return false; })();
    t.check('switches to the replay scene', on, (await obs.state()).current);
    const s1 = await obs.state();
    t.check('plays the saved clip', s1.played.some(p => p.file && /Replay/.test(p.file)), s1.played);
    await t.wait(5500);
    const s2 = await obs.state();
    t.check('goes back after the clip', s2.current !== scene, s2.sceneLog.slice(before));
    const folder = path.join(t.CLIPS, 'Replays by set');
    const files = fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true }).map(String) : [];
    t.check("clip filed in the set's folder", files.some(f => /WINNERS FINAL - Kalas vs Volt/.test(f) && /Replay/.test(f)), files);
  },
};
