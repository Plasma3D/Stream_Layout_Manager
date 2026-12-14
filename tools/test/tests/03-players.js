// Player editor (regression: editing a player used to open the layout editor), saved players, characters.
module.exports = {
  name: 'Players and characters',
  async run(t) {
    const { P, app } = t;
    const pages = async () => (await app.targets()).filter(x => x.type === 'page').map(x => x.url.replace(/^.*\//, ''));
    await P.ev(`SF6Actions.showTab('players'), 1`); await t.wait(300);
    await P.ev(`document.querySelector('[data-act="newProfile"]').click(), 1`); await t.wait(500);
    t.check('+ Add opens the player editor', (await P.ev(`document.querySelector('#peTitle').offsetParent ? document.querySelector('#peTitle').textContent : ''`)) === 'New player');
    await P.ev(`document.querySelector('#peName').value = 'Kalas', document.querySelector('#peTeam').value = 'VOID', document.querySelector('#peSave').click(), 1`); await t.wait(500);
    t.check('saved player is in the list', await P.ev(`JSON.parse(localStorage.getItem('sf6ov:profiles') || '{}').kalas?.team === 'VOID'`));
    await P.ev(`document.querySelector('[title="Edit player"]').click(), 1`); await t.wait(500);
    t.check('Edit opens that player', (await P.ev(`document.querySelector('#peTitle').textContent + ' / ' + document.querySelector('#peTeam').value`)) === 'Edit Kalas / VOID', await P.ev(`document.querySelector('#peTitle').textContent`));
    t.check('…and not the layout editor', !(await pages()).some(u => /editor\.html/.test(u)), await pages());
    await P.ev(`document.querySelector('#peCancel').click(), 1`);
    // characters
    await P.ev(`Sync.update({ game: 'sf6' }), SF6Actions.showTab('match'), 1`); await t.wait(400);
    t.check('SF6 roster in the Character list', (await P.ev(`document.querySelectorAll('#charList option').length`)) >= 25, await P.ev(`document.querySelectorAll('#charList option').length`));
    await P.ev(`Sync.update({ p1: { name: 'Kalas', team: 'VOID', char: 'Ken' }, p2: { name: 'Volt', char: 'Chun-Li' } }), 1`);
    await t.overlay(''); await t.wait(2500);
    const names = await t.inOverlay(`[...d.querySelectorAll('#game .name .ch')].map(n => n.textContent).join(',')`);
    t.check('in-game overlay shows the characters', names === 'Ken,Chun-Li', names);
    await t.overlay('break'); await t.wait(2500);
    const team = await t.inOverlay(`[...d.querySelectorAll('#break .team')].map(n => n.textContent).join(' | ')`);
    t.check('break screen shows the character on the team line', /Ken/.test(team) && /Chun-Li/.test(team), team);
    t.check('character saved with the player', await P.waitFor(`JSON.parse(localStorage.getItem('sf6ov:profiles') || '{}').kalas?.char === 'Ken'`, 4000));
    const r = await P.ev(`fetch('/api/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'T', round: 'R', bestOf: 3, p1: { name: 'Kalas', char: 'Ken', score: 2 }, p2: { name: 'Volt', char: 'Chun-Li', score: 1 } }) }).then(() => fetch('/api/history')).then(r => r.json()).then(h => h[h.length - 1].p1.char)`);
    t.check('set history keeps the character', r === 'Ken', r);
  },
};
