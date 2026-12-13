// Every action that has a shortcut, with its default keys.
// app:    a key while the app window is focused (KeyboardEvent.code, "Shift+" allowed)
// global: an Electron accelerator that works anywhere (OBS or the game focused, Stream Deck)
// Used by main.js (global shortcuts) and the panel (in-app keys + Settings tab).
(function (root) {
  const ACTIONS = [
    { id: 'p1up', label: 'P1 +1', app: 'Digit1', global: 'CommandOrControl+Alt+1' },
    { id: 'p1down', label: 'P1 −1', app: 'Shift+Digit1', global: 'CommandOrControl+Alt+Shift+1' },
    { id: 'p2up', label: 'P2 +1', app: 'Digit2', global: 'CommandOrControl+Alt+2' },
    { id: 'p2down', label: 'P2 −1', app: 'Shift+Digit2', global: 'CommandOrControl+Alt+Shift+2' },
    { id: 'swap', label: 'Swap sides', app: 'KeyS', global: 'CommandOrControl+Alt+S' },
    { id: 'reset', label: 'Reset scores', app: 'KeyR', global: 'CommandOrControl+Alt+R' },
    { id: 'next', label: 'Next set', app: 'KeyN', global: 'CommandOrControl+Alt+N' },
    { id: 'board', label: 'Show / hide scoreboard', app: 'KeyH', global: 'CommandOrControl+Alt+H' },
    { id: 'replay', label: 'Instant replay', app: 'KeyP', global: 'CommandOrControl+Alt+P' },
    { id: 'hlSave', label: 'Save highlight (plays later)', app: 'KeyK', global: 'CommandOrControl+Alt+K' },
    { id: 'hlPlay', label: 'Play saved highlights', app: 'Shift+KeyP', global: 'CommandOrControl+Alt+Shift+P' },
    { id: 'transition', label: 'Play logo transition', app: '', global: 'CommandOrControl+Alt+T' },
  ];
  for (let n = 1; n <= 8; n++) ACTIONS.push({ id: 'scene' + n, label: 'OBS scene ' + n, app: '', global: 'CommandOrControl+Alt+F' + n });

  const defaults = () => ({
    app: Object.fromEntries(ACTIONS.map(a => [a.id, a.app])),
    global: Object.fromEntries(ACTIONS.map(a => [a.id, a.global])),
  });
  // saved keys over the defaults (actions added in a later version get their default)
  function merge(saved) {
    const d = defaults(), s = saved || {};
    for (const kind of ['app', 'global']) for (const id of Object.keys(d[kind])) if (s[kind] && typeof s[kind][id] === 'string') d[kind][id] = s[kind][id];
    return d;
  }
  // "CommandOrControl+Alt+Shift+1" -> "Ctrl+Alt+Shift+1", "Shift+Digit1" -> "Shift+1"
  function show(k) {
    if (!k) return '';
    return k.replace(/CommandOrControl/g, 'Ctrl').replace(/Key([A-Z])\b/g, '$1').replace(/Digit(\d)/g, '$1')
      .replace(/Numpad(\d)/g, 'Num $1').replace(/^num(\d)$/i, 'Num $1').replace(/\+num(\d)/gi, '+Num $1')
      .replace(/Arrow(Up|Down|Left|Right)/g, '$1');
  }
  root.SLMHotkeys = { ACTIONS, defaults, merge, show };
  if (typeof module !== 'undefined') module.exports = root.SLMHotkeys;
})(typeof window !== 'undefined' ? window : globalThis);
