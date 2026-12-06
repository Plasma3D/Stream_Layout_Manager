// start.gg integration (server side). The API token never leaves this process:
// it is stored in the app-data folder and only used for requests to api.start.gg.
const fs = require('fs');
const path = require('path');
const Games = require('./games.js');

const API = process.env.SF6_STARTGG_API || 'https://api.start.gg/gql/alpha'; // override only for testing

module.exports = function createStartgg(dataDir) {
  const TOKEN_FILE = path.join(dataDir, 'startgg.json');
  let token = '';
  try { token = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')).token || ''; } catch { token = ''; }

  // start.gg allows 80 requests/minute: stay well under it
  const stamps = [];
  async function throttle() {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 60000) stamps.shift();
    if (stamps.length >= 70) await new Promise(r => setTimeout(r, 60000 - (now - stamps[0]) + 50));
    stamps.push(Date.now());
  }

  async function gql(query, variables, useToken = token) {
    if (!useToken) throw Object.assign(new Error('Connect your start.gg account first (paste an API token).'), { status: 400 });
    await throttle();
    const r = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${useToken}` },
      body: JSON.stringify({ query, variables }),
    });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('start.gg rejected the token. Create a new one and paste it again.'), { status: 401 });
    if (r.status === 429) throw Object.assign(new Error('start.gg rate limit hit. Wait a minute and try again.'), { status: 429 });
    const j = await r.json().catch(() => ({}));
    if (j.errors?.length) throw Object.assign(new Error(j.errors.map(e => e.message).join('; ')), { status: 502, gqlErrors: true });
    if (!r.ok) throw Object.assign(new Error(`start.gg error ${r.status}`), { status: 502 });
    return j.data;
  }

  // ---------- helpers ----------
  function parseSlug(input) {
    const s = String(input || '').trim();
    const m = /tournament\/([^/?#\s]+)(?:\/events?\/([^/?#\s]+))?/i.exec(s);
    if (!m) return null;
    return { tournament: `tournament/${m[1]}`, event: m[2] ? `tournament/${m[1]}/event/${m[2]}` : null };
  }
  function player(entrant) {
    const part = entrant?.participants?.[0] || {};
    const user = part.user || {};
    return {
      name: (part.gamerTag || entrant?.name || '').trim(),
      team: (part.prefix || '').trim(),
      pronouns: (user.genderPronoun || '').trim(),
      country: (user.location?.country || '').trim(), // full name; the panel maps it to a flag code
    };
  }
  const imageOf = (images, type) => (images || []).find(i => i.type === type)?.url || (images || [])[0]?.url || '';

  // ---------- queries ----------
  const PARTICIPANT = rich => rich
    ? 'participants { gamerTag prefix user { genderPronoun location { country } } }'
    : 'participants { gamerTag prefix }';

  async function connect(newToken) {
    newToken = String(newToken || '').trim();
    if (!newToken) { token = ''; try { fs.unlinkSync(TOKEN_FILE); } catch { } return { connected: false }; }
    const d = await gql('query { currentUser { id player { gamerTag } } }', {}, newToken);
    token = newToken;
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(TOKEN_FILE, JSON.stringify({ token }));
    return { connected: true, user: d.currentUser?.player?.gamerTag || 'start.gg user' };
  }

  async function status() {
    if (!token) return { connected: false };
    try {
      const d = await gql('query { currentUser { id player { gamerTag } } }', {});
      return { connected: true, user: d.currentUser?.player?.gamerTag || 'start.gg user' };
    } catch (e) { return { connected: false, error: e.message }; }
  }

  // tournament or event URL -> event (or a list of events to pick from)
  async function lookup(url, gameId) {
    const slug = parseSlug(url);
    if (!slug) throw Object.assign(new Error('Paste a start.gg tournament or event link, e.g. start.gg/tournament/my-weekly/event/sf6-singles'), { status: 400 });
    const d = await gql(`query ($slug: String) {
      tournament(slug: $slug) { name images { url type } events { id name slug videogame { name } } }
    }`, { slug: slug.tournament });
    const t = d.tournament;
    if (!t) throw Object.assign(new Error('Tournament not found. Check the link (private tournaments need an admin token).'), { status: 404 });
    const events = (t.events || []).map(e => ({ id: String(e.id), name: e.name, slug: e.slug, game: e.videogame?.name || '' }));
    let pick = slug.event ? events.find(e => e.slug === slug.event) : null;
    if (!pick && !slug.event) {
      const g = Games.byId(gameId);
      const same = g.match ? events.filter(e => g.match.test(e.game + ' ' + e.name)) : [];
      if (same.length === 1) pick = same[0];
      else if (events.length === 1) pick = events[0];
    }
    return { tournament: t.name, logo: imageOf(t.images, 'profile'), events, event: pick || null };
  }

  async function sets(eventId) {
    const q = rich => `query ($id: ID, $page: Int, $perPage: Int) {
      event(id: $id) { sets(page: $page, perPage: $perPage, sortType: CALL_ORDER, filters: { hideEmpty: true, state: [1, 2, 4, 6, 7] }) {
        nodes { id fullRoundText identifier state totalGames ${rich ? 'stream { streamName }' : ''}
          slots { entrant { id name ${PARTICIPANT(rich)} } } } } }
    }`;
    let d;
    try { d = await gql(q(true), { id: eventId, page: 1, perPage: 30 }); }
    catch (e) { if (!e.gqlErrors) throw e; d = await gql(q(false), { id: eventId, page: 1, perPage: 30 }); } // schema drift: retry with basics
    const nodes = d.event?.sets?.nodes || [];
    return nodes
      .filter(s => (s.slots || []).filter(x => x?.entrant).length === 2)
      .map(s => ({
        id: String(s.id), round: s.fullRoundText || '', identifier: s.identifier || '', state: s.state,
        bestOf: s.totalGames || 0, stream: s.stream?.streamName || '',
        p1: player(s.slots[0].entrant), p2: player(s.slots[1].entrant),
      }));
  }

  async function entrants(eventId) {
    const q = rich => `query ($id: ID, $page: Int, $perPage: Int) {
      event(id: $id) { entrants(query: { page: $page, perPage: $perPage }) { pageInfo { totalPages } nodes { id name ${PARTICIPANT(rich)} } } }
    }`;
    const out = [];
    let rich = true;
    for (let page = 1; page <= 40; page++) { // up to 2000 players
      let d;
      try { d = await gql(q(rich), { id: eventId, page, perPage: 50 }); }
      catch (e) { if (!e.gqlErrors || !rich) throw e; rich = false; page--; continue; }
      const ent = d.event?.entrants;
      for (const n of ent?.nodes || []) { const p = player(n); if (p.name) out.push(p); }
      if (!ent || page >= (ent.pageInfo?.totalPages || 1)) break;
    }
    return out;
  }

  // ---------- bracket (for the bracket screen) ----------
  // Every phase group of the event (to pick from) + the sets of one group.
  // Default group: the last one (top 8 / finals) once it has players,
  // before that the first one (pools). Cached 15 s: the overlay polls it.
  const bkCache = new Map();
  async function groupSets(id) {
    const out = [];
    for (let page = 1; page <= 6; page++) { // up to 240 sets
      const d = await gql(`query ($id: ID, $page: Int) { phaseGroup(id: $id) { sets(page: $page, perPage: 40, sortType: ROUND) {
        pageInfo { totalPages }
        nodes { id round fullRoundText identifier state winnerId slots { entrant { id name } standing { stats { score { value } } } } } } } }`, { id, page });
      const c = d.phaseGroup?.sets;
      for (const s of c?.nodes || []) {
        const slots = [0, 1].map(i => (s.slots || [])[i] || null);
        out.push({
          id: String(s.id), round: Number(s.round) || 0, roundText: s.fullRoundText || '', identifier: s.identifier || '', state: s.state,
          p: slots.map(sl => ({
            name: String(sl?.entrant?.name || '').split(' | ').pop().trim(), // "TEAM | Tag" -> "Tag"
            score: sl?.standing?.stats?.score?.value ?? null,
            win: !!(s.winnerId && sl?.entrant && String(sl.entrant.id) === String(s.winnerId)),
          })),
        });
      }
      if (!c || page >= (c.pageInfo?.totalPages || 1)) break;
    }
    return out;
  }
  async function bracket(eventId, groupId) {
    const key = eventId + '|' + (groupId || '');
    const hit = bkCache.get(key);
    if (hit && Date.now() - hit.t < 15000) return hit.v;
    const d = await gql(`query ($id: ID) { event(id: $id) { name phases { id name phaseGroups(query: { page: 1, perPage: 64 }) { nodes { id displayIdentifier } } } } }`, { id: eventId });
    const groups = [];
    for (const ph of d.event?.phases || []) {
      const ns = ph.phaseGroups?.nodes || [];
      for (const g of ns) groups.push({ id: String(g.id), name: ns.length > 1 ? `${ph.name} · ${g.displayIdentifier}` : ph.name });
    }
    if (!groups.length) throw Object.assign(new Error('This event has no bracket yet.'), { status: 404 });
    let group = groups.find(g => g.id === String(groupId || '')), sets;
    if (group) sets = await groupSets(group.id);
    else {
      group = groups[groups.length - 1]; sets = await groupSets(group.id);
      if (groups.length > 1 && !sets.some(s => s.p.some(p => p.name))) { group = groups[0]; sets = await groupSets(group.id); }
    }
    const v = { event: d.event?.name || '', group, groups, sets };
    bkCache.set(key, { t: Date.now(), v });
    return v;
  }

  return { connect, status, lookup, sets, entrants, bracket, parseSlug, get connected() { return !!token; } };
};
