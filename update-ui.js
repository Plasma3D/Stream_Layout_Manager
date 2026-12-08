/* Desktop app: "a new version is out" bar (see updater.js). */
(function () {
  'use strict';
  const app = window.sf6app;
  if (!app || !app.onUpdate) return;
  const bar = document.createElement('div');
  bar.className = 'updbar'; bar.hidden = true;
  bar.innerHTML = '<span class="upd-msg"></span><span class="upd-btns"><button class="btn sm primary upd-go"></button><button class="btn ghost sm upd-later">Later</button></span>';
  document.body.append(bar);
  const msg = bar.querySelector('.upd-msg'), go = bar.querySelector('.upd-go'), later = bar.querySelector('.upd-later');
  let canInstall = false;
  app.onUpdate(u => {
    canInstall = u.canInstall;
    msg.textContent = `Version ${u.version} is out (you have ${u.current}).`;
    go.textContent = canInstall ? 'Update now' : 'Download';
    go.title = canInstall ? 'Downloads the installer, closes the app, updates it and opens it again. Your saved data is kept.' : 'Opens the release page';
    go.disabled = false; later.hidden = false; bar.hidden = false;
  });
  app.onUpdateProgress(p => {
    if (p.error) { msg.textContent = 'Update failed: ' + p.error; go.disabled = false; go.textContent = 'Try again'; later.hidden = false; return; }
    msg.textContent = p.done ? 'Installing… the app closes and opens again by itself.' : `Downloading the update… ${p.pct}%`;
  });
  go.addEventListener('click', () => {
    if (!canInstall) { app.openUpdatePage(); bar.hidden = true; return; }
    go.disabled = true; later.hidden = true; msg.textContent = 'Downloading the update…';
    app.installUpdate();
  });
  later.addEventListener('click', () => { bar.hidden = true; });
})();
