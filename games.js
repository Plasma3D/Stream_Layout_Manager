/* Games the overlay can be used with. Shared by the panel (browser) and the
   start.gg lookup (Node). Only games with `auto: true` support auto score and
   auto switch: those read the game's own HUD, which is built for SF6 only. */
(function (root) {
  // ref: reference frame for the panel preview (1920x1080, the game's HUD mid-fight)
  const GAMES = [
    { id: 'sf6', name: 'Street Fighter 6', match: /street fighter 6|\bsf6\b/i, auto: true, ref: 'assets/sf6-hud-reference.webp' },
    { id: 'ggst', name: 'Guilty Gear -Strive-', match: /guilty gear|strive|\bggst\b/i, ref: 'assets/ref/ggst.jpg' },
    { id: 'cotw', name: 'Fatal Fury: City of the Wolves', match: /fatal fury|city of the wolves|\bcotw\b/i, ref: 'assets/ref/cotw.jpg' },
    { id: 'avatar', name: 'Avatar', match: /avatar/i, ref: 'assets/ref/avatar.jpg' },
    { id: 'cvs2', name: 'Capcom vs. SNK 2', match: /capcom vs\.? ?snk 2|\bcvs2\b/i, ref: 'assets/ref/cvs2.jpg' },
    { id: 'vf5', name: 'Virtua Fighter 5 R.E.V.O.', match: /virtua fighter|\bvf5\b|r\.?e\.?v\.?o/i, ref: 'assets/ref/vf5.jpg' },
    { id: 'other', name: 'Other game', match: null },
  ];
  const byId = id => GAMES.find(g => g.id === id) || GAMES[0];
  const api = { GAMES, byId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Games = api;
})(this);
