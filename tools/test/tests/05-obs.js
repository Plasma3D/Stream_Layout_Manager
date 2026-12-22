// Connect to OBS, scene buttons, "Set up OBS for me" (twice: the second run adds nothing).
module.exports = {
  name: 'OBS connect and setup',
  async run(t) {
    const { P, obs } = t;
    await t.connectObs();
    t.check('connects to OBS', t.shared.obsConnected);
    const btns = await P.waitFor(`[...document.querySelectorAll('#sceneGrid .scene-btn')].map(b => b.dataset.scene).join(',')`, 5000);
    t.check('shows OBS scenes as buttons', /Game/.test(btns) && /Break/.test(btns), btns);
    const setup = async () => {
      await P.ev(`document.querySelector('#obsSetup').click(), 1`); await t.wait(500);
      await P.ev(`[...document.querySelectorAll('#autoBtns button')].find(b => b.textContent === 'Set up OBS').click(), 1`);
      await P.waitFor(`/scene|ready|added|nothing/i.test(document.querySelector('#autoMsg').textContent) && !/Setting up/i.test(document.querySelector('#autoMsg').textContent)`, 15000);
      await t.wait(1500);
      return obs.state();
    };
    const a = await setup();
    t.check('makes a Starting soon scene', a.scenes.includes('Starting soon'), a.scenes);
    t.check('makes a Be right back scene', a.scenes.includes('Be right back'), a.scenes);
    t.check('makes the screen scenes', ['In-game', 'Commentary', 'Play cam', 'Bracket'].every(s => a.scenes.includes(s)) && a.scenes.some(s => /Replay/.test(s)), a.scenes);
    const withTrans = a.scenes.filter(s => (a.items[s] || []).includes('Transition'));
    t.check('logo transition on top of the new scenes', ['In-game', 'Starting soon'].every(s => withTrans.includes(s)), a.items);
    t.check("OBS's transition set to Cut", a.curTrans === 'Cut', a.curTrans);
    const urls = Object.values(a.settings).map(s => s && s.url).filter(Boolean).join(' ');
    t.check('overlay browser sources point at the app', /overlay\.html\?scene=soon/.test(urls) && /overlay\.html\?scene=brb/.test(urls) && /overlay\.html\?scene=break/.test(urls), urls);
    const b = await setup();
    t.check('running it again adds nothing', b.scenes.length === a.scenes.length && JSON.stringify(b.items) === JSON.stringify(a.items), b.scenes);
  },
};
