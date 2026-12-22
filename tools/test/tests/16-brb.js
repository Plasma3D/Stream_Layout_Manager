// Be right back: show it now, +5 min, countdown on the screen, back to the game scene at zero.
module.exports = {
  name: 'Be right back',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    await P.ev(`SF6Actions.showTab('obs'), 1`);
    if ((await obs.state()).scenes.includes('Be right back')) {
      await P.ev(`document.querySelector('#brbGo').click(), 1`); await t.wait(1000);
      t.check('▶ Show Be right back now switches OBS', (await obs.state()).current === 'Be right back', (await obs.state()).current);
    }
    await P.ev(`document.querySelector('#brbClear').click(), document.querySelector('[data-brb="5"]').click(), 1`); await t.wait(500);
    const left = await P.ev(`Math.round((Sync.state.brb.at - Date.now()) / 1000)`);
    t.check('+5 min sets the return 5 minutes ahead', left > 290 && left <= 300, left);
    t.check('panel shows back in', /^back in [45]:\d\d$/.test(await P.ev(`document.querySelector('#brbLeft').textContent`)), await P.ev(`document.querySelector('#brbLeft').textContent`));
    t.check('Starting soon is not touched', !(await P.ev(`Sync.state.soon.at`)));
    await P.ev(`Sync.update({ brbTitle: 'SHORT BREAK' }), 1`);
    await t.overlay('brb'); await t.wait(2000);
    const scr = await t.inOverlay(`d.querySelector('#break .status-text').textContent + ' / ' + d.querySelector('.soon-l').textContent + ' ' + d.querySelector('.soon-t').textContent`);
    t.check('screen: own title and BACK IN countdown', /^SHORT BREAK \/ BACK IN [45]:\d\d$/.test(scr), scr);
    await P.shot('screen-brb.png');
    await P.ev(`Sync.update({ brb: { at: Date.now() + 2500, scene: 'Game', done: 0 } }), 1`);
    const sw = await (async () => { for (let i = 0; i < 20; i++) { if ((await obs.state()).current === 'Game') return true; await t.wait(300); } return false; })();
    t.check('OBS goes back to the game scene at zero', sw, (await obs.state()).current);
    t.check('screen says BACK NOW', (await t.inOverlay(`d.querySelector('.soon-l').textContent + ' ' + d.querySelector('.soon-t').textContent`)) === 'BACK NOW');
    await P.ev(`Sync.update({ brb: { at: 0, scene: '' }, brbTitle: 'BE RIGHT BACK' }), 1`);
  },
};
