// Score buttons, first-to cap, swap, reset (asks twice), round; what the in-game overlay shows.
module.exports = {
  name: 'Score, swap, reset',
  async run(t) {
    const { P } = t;
    await P.ev(`Sync.update({ p1: { name: 'Kalas', team: 'VOID', score: 0, char: '' }, p2: { name: 'Volt', team: '', score: 0, char: '' }, bestOf: 3, round: 'WINNERS FINAL' }), 1`);
    await t.wait(300);
    await P.ev(`SF6Actions.addScore('p1', 1), SF6Actions.addScore('p1', 1), SF6Actions.addScore('p2', 1), 1`); await t.wait(300);
    const sc = () => P.ev(`Sync.state.p1.score + '-' + Sync.state.p2.score`);
    t.check('+1 adds a game', (await sc()) === '2-1', await sc());
    await P.ev(`SF6Actions.addScore('p1', 1), 1`); await t.wait(200);
    t.check('score stops at first-to (BO3 → 2)', (await sc()) === '2-1', await sc());
    await P.ev(`SF6Actions.addScore('p2', -1), 1`); await t.wait(200);
    t.check('−1 takes a game away', (await sc()) === '2-0', await sc());
    await t.overlay(''); await t.wait(2500);
    const ov = await t.inOverlay(`JSON.stringify({ names: [...d.querySelectorAll('#game .name')].map(n => n.textContent), score: [...d.querySelectorAll('#game .digits')].map(x => (x.querySelector('.d:not(.out)') || {}).textContent), round: d.querySelector('#game .round-text').textContent })`);
    const o = JSON.parse(ov);
    t.check('overlay shows the names', /Kalas/.test(o.names[0]) && /VOID/.test(o.names[0]) && /Volt/.test(o.names[1]), o.names);
    t.check('overlay shows the score', o.score.join('-') === '2-0', o.score);
    t.check('overlay shows the round', o.round === 'WINNERS FINAL', o.round);
    await P.shot('overlay-game.png');
    await P.ev(`SF6Actions.swap(), 1`); await t.wait(300);
    t.check('swap moves names and scores', (await P.ev(`Sync.state.p1.name + ' ' + Sync.state.p1.score + ' / ' + Sync.state.p2.name + ' ' + Sync.state.p2.score`)) === 'Volt 0 / Kalas 2', await P.ev(`JSON.stringify([Sync.state.p1, Sync.state.p2].map(p => p.name + ' ' + p.score))`));
    await P.ev(`SF6Actions.resetScores(), 1`); await t.wait(200);
    t.check('reset asks first (first press does nothing)', (await sc()) === '0-2', await sc());
    await P.ev(`SF6Actions.resetScores(), 1`); await t.wait(300);
    t.check('second press resets', (await sc()) === '0-0', await sc());
    await P.ev(`SF6Actions.swap(), 1`);
  },
};
