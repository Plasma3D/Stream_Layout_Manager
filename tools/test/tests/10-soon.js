// Starting soon: +5 min, countdown on the screen, switch OBS scene at zero.
module.exports = {
  name: 'Starting soon',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    await P.ev(`SF6Actions.showTab('obs'), document.querySelector('#soonClear').click(), document.querySelector('[data-soon="5"]').click(), 1`); await t.wait(500);
    const left = await P.ev(`Math.round((Sync.state.soon.at - Date.now()) / 1000)`);
    t.check('+5 min sets the start 5 minutes ahead', left > 290 && left <= 300, left);
    t.check('panel shows the time and countdown', /^\d\d:\d\d$/.test(await P.ev(`document.querySelector('#soonAt').value`)) && /starts in [45]:\d\d/.test(await P.ev(`document.querySelector('#soonLeft').textContent`)), await P.ev(`document.querySelector('#soonLeft').textContent`));
    await t.overlay('soon'); await t.wait(2500);
    const clk = await t.inOverlay(`d.querySelector('.soon-l').textContent + ' ' + d.querySelector('.soon-t').textContent`);
    t.check('screen counts down', /^STARTS IN [45]:\d\d$/.test(clk), clk);
    await P.ev(`Sync.update({ soon: { at: Date.now() + 2500, scene: 'Break', done: 0 } }), 1`);
    await P.ev(`fetch('/api/state').then(() => 1)`);
    const sw = await (async () => { for (let i = 0; i < 20; i++) { if ((await obs.state()).current === 'Break') return true; await t.wait(300); } return false; })();
    t.check('OBS switches to the picked scene at zero', sw, (await obs.state()).current);
    t.check('screen says STARTING NOW', (await t.inOverlay(`d.querySelector('.soon-l').textContent + ' ' + d.querySelector('.soon-t').textContent`)) === 'STARTING NOW');
    await P.ev(`Sync.update({ soon: { at: 0, scene: '' } }), 1`);
  },
};
