// Go live: checklist with fixes, start stream, live health (time, bitrate), stop with two clicks.
module.exports = {
  name: 'Go live and stream health',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    t.check('Go live button shows when OBS is connected', await P.waitFor(`!document.querySelector('#livePill').hidden && document.querySelector('#livePill').textContent === 'Go live'`, 5000));
    await P.ev(`document.querySelector('#livePill').click(), 1`);
    await P.waitFor(`document.querySelectorAll('.gl-row').length >= 5`, 8000);
    const rows = () => P.ev(`[...document.querySelectorAll('.gl-row')].map(r => r.className.replace('gl-row ', '') + ' ' + r.querySelector('b').textContent + ': ' + r.querySelector('span').textContent)`);
    let r = await rows();
    t.check('checklist: OBS, where it streams, overlay', ['ok OBS', 'ok Streaming to', 'ok Overlay'].every(x => r.some(y => y.startsWith(x))), r);
    t.check('checklist finds the muted mic', r.some(y => y.startsWith('bad Mic') && /muted/.test(y)), r);
    await P.shot('golive-checklist.png');
    await P.ev(`[...document.querySelectorAll('.gl-row button')].filter(b => /Unmute|Turn on/.test(b.textContent)).forEach(b => b.click()), 1`);
    await t.wait(300);
    await P.waitFor(`document.querySelectorAll('.gl-row').length >= 5 && ![...document.querySelectorAll('.gl-row')].some(r => r.classList.contains('bad'))`, 8000);
    r = await rows();
    t.check('Unmute fixes it', r.some(y => y.startsWith('ok Mic')), r);
    t.check('button says Start stream when all is fine', (await P.ev(`document.querySelector('#glGo').textContent`)) === '▶ Start stream');
    await P.ev(`document.querySelector('#glGo').click(), 1`);
    const live = await P.waitFor(`/^LIVE \\d+:\\d\\d · [\\d.]+ Mb\\/s/.test(document.querySelector('#livePill').textContent) && document.querySelector('#livePill').textContent`, 10000);
    t.check('starts the stream; shows LIVE time and bitrate', !!live && (await obs.state()).streaming, live);
    await P.shot('golive-live.png');
    await P.ev(`document.querySelector('#livePill').click(), 1`); await t.wait(400);
    t.check('one click does not stop it', (await obs.state()).streaming);
    await P.ev(`document.querySelector('#livePill').click(), 1`); await t.wait(2500);
    t.check('second click stops it', !(await obs.state()).streaming && (await P.ev(`document.querySelector('#livePill').textContent`)) === 'Go live');
  },
};
