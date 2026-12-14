// The app opens, the panel talks to its server, the version is right.
const pkg = require('../../../package.json');
module.exports = {
  name: 'App starts',
  async run(t) {
    const { P } = t;
    t.check('panel window opens', (await P.ev('document.title')) === 'Stream Layout Manager');
    t.check('live sync to the server', await P.waitFor(`document.querySelector('.conn-text').textContent === 'Live'`), await P.ev(`document.querySelector('.conn-text').textContent`));
    const ver = await P.waitFor(`document.querySelector('#setVersion').textContent`, 8000);
    t.check(`Settings shows version ${pkg.version}`, String(ver).includes(pkg.version), ver);
    const st = await P.ev(`fetch('/api/state').then(r => r.ok)`);
    t.check('server answers /api/state', st);
    await P.ev(`SF6Actions.showTab('match'), 1`);
    await P.shot('panel-match.png');
  },
};
