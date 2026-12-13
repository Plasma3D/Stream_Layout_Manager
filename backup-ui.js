/* Settings tab → Move to another PC: one .zip with every setting, upload and saved player,
   without logins (start.gg token, Challonge key, phone PIN, OBS password, chat sign-ins)
   and without this PC's window position. Import restores it all, then reloads the panel. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const A = window.SF6Actions, app = window.sf6app;
  const toast = (m, ms) => A.toast(m, ms);
  const btnExp = $('#bkExport'), btnImp = $('#bkImport'), file = $('#bkFile'), msg = $('#bkMsg');
  // this panel's own settings (saved players, preferences, OBS tab, Program / chat view…)
  const SKIP = new Set(['sf6ov:state']); // file mode only: the server keeps the real state
  function panelSettings() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!/^sf6ov:/.test(k) || SKIP.has(k)) continue;
      out[k] = localStorage.getItem(k);
    }
    // the OBS password is a login: it stays on this PC
    if (out['sf6ov:auto']) { try { const c = JSON.parse(out['sf6ov:auto']); delete c.pass; out['sf6ov:auto'] = JSON.stringify(c); } catch { delete out['sf6ov:auto']; } }
    return out;
  }
  const day = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';

  btnExp.addEventListener('click', async () => {
    btnExp.disabled = true; msg.textContent = 'Making the backup…';
    try {
      const desktop = app && app.backupGet ? await app.backupGet() : null;
      const version = app && app.getSettings ? ((await app.getSettings()) || {}).version : '';
      const r = await fetch('/api/backup/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, panel: panelSettings(), desktop }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'Error ' + r.status);
      const blob = await r.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `Stream-Layout-Manager-settings-${day()}.zip`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      msg.textContent = `Backup ready (${mb(blob.size)}). Copy the .zip to the other PC and use Import there.`;
    } catch (e) { msg.textContent = ''; toast('Export failed: ' + e.message, 4000); }
    finally { btnExp.disabled = false; }
  });

  // after the reload: say it worked
  const done = sessionStorage.getItem('slm:imported');
  if (done) { sessionStorage.removeItem('slm:imported'); setTimeout(() => toast(done, 5000), 600); }
  btnImp.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    if (!confirm(`Replace the settings on this PC with "${f.name}"?\n\nEverything is replaced: overlay, layouts, presets, saved players, uploads, OBS tab, shortcuts and app settings. Logins on this PC (start.gg, Challonge, phone PIN, OBS password, chat) are kept.`)) return;
    btnImp.disabled = true; msg.textContent = 'Importing…';
    try {
      const r = await fetch('/api/backup/import', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: f });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
      // this panel's settings: replace them all, keep this PC's OBS password
      let pass = ($('#autoPass') && $('#autoPass').value) || '';
      if (!pass) try { pass = (JSON.parse(localStorage.getItem('sf6ov:auto') || '{}') || {}).pass || ''; } catch { }
      for (const k of Object.keys(panelSettings())) if (k !== 'sf6ov:tab') localStorage.removeItem(k);
      for (const [k, v] of Object.entries(j.panel || {})) if (/^sf6ov:/.test(k) && !SKIP.has(k) && typeof v === 'string') localStorage.setItem(k, v);
      if (pass) { try { const c = JSON.parse(localStorage.getItem('sf6ov:auto') || '{}') || {}; c.pass = pass; localStorage.setItem('sf6ov:auto', JSON.stringify(c)); } catch { } }
      // from here until the reload nothing on this page may save its old copy over the import
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (this === localStorage && /^sf6ov:/.test(k)) return; return setItem.call(this, k, v); };
      if (j.desktop && app && app.backupSet) await app.backupSet(j.desktop);
      sessionStorage.setItem('slm:imported', `Settings imported: ${j.layouts} layouts, ${j.presets} presets, ${j.uploads} files. Sign in again where you need to.`);
      location.reload();
    } catch (e) { msg.textContent = ''; toast('Import failed: ' + e.message, 5000); btnImp.disabled = false; }
  });
})();
