#!/usr/bin/env node
// Stream Layout Manager test suite: starts the real app on an empty data folder with a fake OBS and
// checks every feature. Your own settings are never touched.
//   npm test                    all offline tests
//   npm test -- --online        also the ones that need the internet (YouTube / Twitch chat, iTunes covers)
//   npm test -- --only replay   only tests whose name contains "replay" (comma separated)
//   npm test -- --keep          keep the temporary data folder
// Screenshots of every screen go to tools/test/out/.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const L = require('./lib');

const args = process.argv.slice(2);
const opt = { online: args.includes('--online'), keep: args.includes('--keep'), only: (args[args.indexOf('--only') + 1] || '').split(',').filter(Boolean) };
if (!args.includes('--only')) opt.only = [];
const C = { ok: s => `\x1b[32m${s}\x1b[0m`, bad: s => `\x1b[31m${s}\x1b[0m`, dim: s => `\x1b[2m${s}\x1b[0m`, b: s => `\x1b[1m${s}\x1b[0m` };

(async () => {
  const t0 = Date.now();
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'slm-test-'));
  fs.rmSync(L.OUT, { recursive: true, force: true }); fs.mkdirSync(L.OUT, { recursive: true });
  const CLIPS = path.join(TMP, 'clips'); fs.mkdirSync(CLIPS);
  const PORT = 3990, DBG = 9390, OBS_PORT = 4466;
  const started = []; // everything to stop at the end
  const cleanup = () => { for (const s of started.reverse()) try { s(); } catch { } if (!opt.keep) fs.rmSync(TMP, { recursive: true, force: true }); };
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  const tests = fs.readdirSync(path.join(__dirname, 'tests')).filter(f => /^\d+-.*\.js$/.test(f)).sort()
    .map(f => ({ file: f, ...require(path.join(__dirname, 'tests', f)) }))
    .filter(t => (opt.online || !t.online) && (!opt.only.length || opt.only.some(o => t.name.toLowerCase().includes(o.toLowerCase()) || t.file.includes(o))));
  console.log(C.b(`Stream Layout Manager tests: ${tests.length}`) + C.dim(`  (data: ${TMP})`));

  let app, P, obsProc;
  const results = [];
  try {
    app = await L.startApp({ data: path.join(TMP, 'app'), port: PORT, dbg: DBG });
    started.push(() => app.kill());
    P = await app.panel();
    // a real 4 s video with a running clock, made by the app's own browser: the "replays" the fake OBS saves
    const SAMPLE = path.join(TMP, 'sample.webm');
    const b64 = await P.ev(`(async () => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); const t0 = performance.now();
      const draw = () => { g.fillStyle = '#123'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#ffd600'; g.font = 'bold 120px sans-serif'; g.fillText(((performance.now() - t0) / 1000).toFixed(1) + 's', 120, 230); };
      const iv = setInterval(draw, 33); draw();
      const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' }); const parts = [];
      rec.ondataavailable = e => parts.push(e.data); rec.start();
      await new Promise(r => setTimeout(r, 4000)); rec.stop(); await new Promise(r => rec.onstop = r); clearInterval(iv);
      const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = '';
      for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); })()`);
    fs.writeFileSync(SAMPLE, Buffer.from(b64, 'base64'));
    obsProc = spawn(process.execPath, [path.join(__dirname, 'fake-obs.js')], { stdio: 'ignore', env: { ...process.env, FAKE_OBS_PORT: String(OBS_PORT), CLIP_DIR: CLIPS, SAMPLE, CLIP_LEN: '3', APP_PORT: String(PORT) } });
    started.push(() => L.killTree(obsProc.pid));
    await L.wait(600);

    const obs = {
      url: `ws://127.0.0.1:${OBS_PORT}`,
      state: async () => (await fetch(`http://127.0.0.1:${OBS_PORT}/`)).json(),
      get: p => fetch(`http://127.0.0.1:${OBS_PORT}${p}`).then(r => r.text()),
    };
    const shared = {}; // tests can leave things for later ones (e.g. "connected")
    for (const t of tests) {
      const checks = [], errStart = P.errs.length, s0 = Date.now();
      const ctx = {
        app, P, obs, shared, TMP, CLIPS, PORT, opt, wait: L.wait, overlay: (scene, id) => L.overlayFrame(P, scene, id), inOverlay: (js, id) => L.inOverlay(P, js, id),
        startApp: o => L.startApp(o).then(a => { started.push(() => a.kill()); return a; }),
        check(label, ok, detail) { checks.push({ label, ok: !!ok, detail }); return !!ok; },
        // connect the panel to the fake OBS (once)
        async connectObs() {
          if (shared.obsConnected) return;
          await P.ev(`SF6Actions.showTab('obs'), document.querySelector('#autoUrl').value = ${JSON.stringify(`ws://127.0.0.1:${OBS_PORT}`)}, document.querySelector('#autoConnect').click(), 1`);
          shared.obsConnected = !!(await P.waitFor(`document.querySelector('#obsPill').classList.contains('on')`, 10000));
          await L.wait(800);
        },
      };
      let crash = null;
      try { await t.run(ctx); } catch (e) { crash = e; }
      const errs = P.errs.slice(errStart);
      if (errs.length) checks.push({ label: 'no errors in the panel or overlays', ok: false, detail: errs.map(e => e.split('\n').slice(0, 2).join(' ')).join(' | ') });
      if (crash) checks.push({ label: 'test ran to the end', ok: false, detail: crash.message });
      const fail = checks.filter(c => !c.ok);
      results.push({ name: t.name, ok: !fail.length, fail, n: checks.length });
      console.log(`${fail.length ? C.bad('FAIL') : C.ok('PASS')}  ${t.name.padEnd(34)} ${C.dim(checks.length + ' checks, ' + ((Date.now() - s0) / 1000).toFixed(1) + ' s')}`);
      for (const f of fail) console.log(C.bad('      ✕ ' + f.label) + (f.detail !== undefined ? C.dim('  → ' + (typeof f.detail === 'string' ? f.detail : JSON.stringify(f.detail)).slice(0, 400)) : ''));
    }
  } catch (e) {
    console.log(C.bad('Could not run the tests: ' + e.message));
    results.push({ name: 'setup', ok: false, fail: [{ label: e.message }] });
  } finally {
    if (P) P.close();
    cleanup();
  }
  const bad = results.filter(r => !r.ok);
  console.log('\n' + (bad.length ? C.bad(C.b(`${bad.length} of ${results.length} FAILED`)) : C.ok(C.b(`ALL ${results.length} PASSED`))) + C.dim(`  in ${((Date.now() - t0) / 1000).toFixed(0)} s · screenshots: tools/test/out/`));
  process.exit(bad.length ? 1 : 0);
})();
