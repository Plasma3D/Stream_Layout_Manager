// Every overlay screen loads without errors (a screenshot of each goes to tools/test/out/).
module.exports = {
  name: 'Every screen loads',
  async run(t) {
    const { P } = t;
    await P.ev(`Sync.update({ event: 'FIGHT NIGHT 42', casters: 'Ana & Bo', caster1: 'Ana', caster2: 'Bo', soon: { at: Date.now() + 300000 } }), 1`);
    for (const [scene, title] of [['', null], ['soon', 'STARTING SOON'], ['break', 'UP NEXT'], ['casters', 'COMMENTARY'], ['playcam', 'PLAYER CAM'], ['replay', 'INSTANT REPLAY'], ['bracket', 'BRACKET'], ['pools', 'POOLS']]) {
      await t.overlay(scene); await t.wait(2200);
      const cls = await t.inOverlay(`d.body.className`);
      t.check(`${scene || 'game'}: loads`, new RegExp('scene-' + (scene === 'soon' ? 'soon' : scene || 'game')).test(cls), cls);
      if (title) { const got = await t.inOverlay(`(d.querySelector('#break .status-text') || {}).textContent`); t.check(`${scene}: title ${title}`, got === title, got); }
      await P.shot(`screen-${scene || 'game'}.png`);
    }
    const tr = await P.ev(`fetch('transition.html').then(r => r.status)`);
    t.check('logo transition page served', tr === 200, tr);
  },
};
