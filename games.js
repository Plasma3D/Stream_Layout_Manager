/* Games the overlay can be used with. Shared by the panel (browser) and the
   start.gg lookup (Node). Only games with `auto: true` support auto score and
   auto switch: those read the game's own HUD, which is built for SF6 only. */
(function (root) {
  const GAMES = [
    { id: 'sf6', name: 'Street Fighter 6', match: /street fighter 6|\bsf6\b/i, auto: true },
    { id: 't8', name: 'Tekken 8', match: /tekken 8|\bt8\b/i },
    { id: 'ggst', name: 'Guilty Gear -Strive-', match: /guilty gear|strive|\bggst\b/i },
    { id: 'cotw', name: 'Fatal Fury: City of the Wolves', match: /fatal fury|city of the wolves|\bcotw\b/i },
    { id: 'mk1', name: 'Mortal Kombat 1', match: /mortal kombat|\bmk1\b/i },
    { id: '2xko', name: '2XKO', match: /2xko/i },
    { id: 'gbvsr', name: 'Granblue Fantasy Versus: Rising', match: /granblue|\bgbvsr?\b/i },
    { id: 'other', name: 'Other game', match: null },
  ];
  const byId = id => GAMES.find(g => g.id === id) || GAMES[0];
  const api = { GAMES, byId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Games = api;
})(this);
