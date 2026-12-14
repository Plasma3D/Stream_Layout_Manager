// Now playing: a fake "Spotify.exe" window titled "Artist - Song" (Windows) → panel + break screen; closed → hides.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { killTree } = require('../lib');
module.exports = {
  name: 'Spotify now playing',
  async run(t) {
    const { P } = t;
    if (process.platform !== 'win32') return t.check('Windows only (skipped)', true);
    const dir = path.join(t.TMP, 'fakesp'); fs.mkdirSync(dir, { recursive: true });
    const exe = path.join(dir, 'Spotify.exe');
    fs.copyFileSync(path.join(process.env.WINDIR, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), exe);
    const ps = s => execFileSync('powershell.exe', ['-NoProfile', '-Command', s]).toString().trim();
    const pid = ps(`(Start-Process conhost.exe -ArgumentList '"${exe}" -NoProfile -NoExit -Command "$host.ui.RawUI.WindowTitle=''Daft Punk - One More Time''"' -WindowStyle Minimized -PassThru).Id`);
    const stop = () => { killTree(Number(pid)); try { ps(`Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${exe}' } | Stop-Process -Force`); } catch { } };
    try {
      await P.ev(`SF6Actions.showTab('event'), (() => { const c = document.querySelector('input[data-k="music.on"]'); if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change')); } return 1; })()`);
      const now = await P.waitFor(`/Daft Punk/.test(document.querySelector('#npNow').textContent) && document.querySelector('#npNow').textContent`, 15000);
      t.check('panel shows the song', now === '♪ Daft Punk – One More Time', now);
      await t.overlay('break'); await t.wait(2500);
      const np = await t.inOverlay(`d.querySelector('.np').hidden ? 'hidden' : d.querySelector('.np-t').textContent + ' / ' + d.querySelector('.np-a').textContent`);
      t.check('break screen shows it', np === 'One More Time / Daft Punk', np);
      if (t.opt.online) t.check('cover found (online)', await P.waitFor(`/^https:/.test(Sync.state.music.art)`, 10000), await P.ev(`Sync.state.music.art`));
      await P.shot('now-playing.png');
    } finally { stop(); }
    const gone = await P.waitFor(`document.querySelector('#npNow').textContent === "Spotify isn't open"`, 12000);
    t.check('Spotify closed → hides', gone && (await t.inOverlay(`d.querySelector('.np').hidden`)) === true, await P.ev(`document.querySelector('#npNow').textContent`));
    await P.ev(`Sync.update({ music: { on: false } }), 1`);
  },
};
