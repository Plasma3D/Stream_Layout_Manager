// Challonge integration (server side), next to start.gg: a challonge.com link works the same way.
// The API key stays in this process (saved in the app-data folder) and is only sent to api.challonge.com.
// Everything is shaped like startgg.js returns it, so the panel, bracket screen and pools screen
// don't care where an event comes from. Event ids are "cg:<tournament>" (start.gg ids are numbers).
const fs = require('fs');
const path = require('path');

const API = process.env.SLM_CHALLONGE_API || 'https://api.challonge.com/v1'; // override only for testing

module.exports = function createChallonge(dataDir, summary) {
  const KEY_FILE = path.join(dataDir, 'challonge.json');
  let key = '';
  try { key = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')).key || ''; } catch { key = ''; }

  const err = (msg, status) => Object.assign(new Error(msg), { status });
  async function api(p, useKey = key) {
    if (!useKey) throw err('Connect Challonge first (paste your API key).', 400);
    const u = `${API}${p}${p.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(useKey)}`;
    const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'StreamLayoutManager' } });
    if (r.status === 401) throw err('Challonge rejected the API key. Copy it again from challonge.com/settings/developer.', 401);
    if (r.status === 404) throw err('Tournament not found on Challonge. Check the link (and that the key\'s account can see it).', 404);
    if (r.status === 429) throw err('Challonge rate limit hit. Wait a minute and try again.', 429);
    const j = await r.json().catch(() => null);
    if (!r.ok) throw err((j && j.errors && [].concat(j.errors).join('; ')) || `Challonge error ${r.status}`, 502);
    return j;
  }

  // ---------- links ----------
  // challonge.com/my_weekly, challonge.com/es/my_weekly, myorg.challonge.com/my_weekly → "my_weekly" / "myorg-my_weekly"
  function parseUrl(input) {
    const s = String(input || '').trim();
    const m = /(?:^|\/\/|\s)(?:([a-z0-9-]+)\.)?challonge\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:tournaments\/)?([a-z0-9_]+)/i.exec(s);
    if (!m) return null;
    const sub = m[1] && !/^(www|api)$/i.test(m[1]) ? m[1].toLowerCase() : '';
    return sub ? `${sub}-${m[2]}` : m[2];
  }
  const isUrl = s => !!parseUrl(s);
  const idOf = eventId => String(eventId || '').replace(/^cg:/, '').replace(/[^a-zA-Z0-9_-]/g, '');

  // ---------- account ----------
  async function connect(newKey) {
    newKey = String(newKey || '').trim();
    if (!newKey) { key = ''; try { fs.unlinkSync(KEY_FILE); } catch { } return { connected: false }; }
    await api('/tournaments.json?state=all&page=1&per_page=1', newKey); // checks the key
    key = newKey;
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(KEY_FILE, JSON.stringify({ key }));
    return { connected: true };
  }
  async function status() {
    if (!key) return { connected: false };
    try { await api('/tournaments.json?state=all&page=1&per_page=1'); return { connected: true }; }
    catch (e) { return { connected: e.status !== 401, error: e.message }; }
  }

  // ---------- one tournament (players + matches), cached 15 s: the overlays poll ----------
  const cache = new Map();
  async function load(eventId) {
    const id = idOf(eventId);
    if (!id) throw err('Paste a Challonge tournament link, e.g. challonge.com/my_weekly', 400);
    const hit = cache.get(id);
    if (hit && Date.now() - hit.t < 15000) return hit.v;
    const j = await api(`/tournaments/${encodeURIComponent(id)}.json?include_participants=1&include_matches=1`);
    const t = (j && j.tournament) || {};
    // in a group stage, matches name players by their group ids
    const names = new Map();
    for (const { participant: p } of t.participants || []) {
      if (!p) continue;
      const n = String(p.display_name || p.name || p.username || '').trim();
      names.set(p.id, n);
      for (const g of p.group_player_ids || []) names.set(g, n);
    }
    const matches = (t.matches || []).map(x => x.match).filter(Boolean);
    const v = { id, t, names, matches };
    cache.set(id, { t: Date.now(), v });
    return v;
  }
  // "TEAM | Tag" → team + tag, like start.gg prefixes
  function person(full) {
    const s = String(full || '').trim(), i = s.lastIndexOf(' | ');
    return i > 0 ? { name: s.slice(i + 3).trim(), team: s.slice(0, i).trim() } : { name: s, team: '' };
  }
  const player = full => ({ ...person(full), pronouns: '', country: '' });

  // "2-1" → [2, 1]; "3-1,1-3,3-0" (one score per game) → games won each
  function scoresOf(csv) {
    const parts = String(csv || '').split(',').map(s => /^\s*(-?\d+)\s*-\s*(-?\d+)\s*$/.exec(s)).filter(Boolean).map(m => [Number(m[1]), Number(m[2])]);
    if (!parts.length) return [null, null];
    if (parts.length === 1) return parts[0];
    return parts.reduce((a, [x, y]) => [a[0] + (x > y ? 1 : 0), a[1] + (y > x ? 1 : 0)], [0, 0]);
  }

  // ---------- formats ----------
  // One stage (a group, or the whole bracket / final stage) is double elimination, single elimination or
  // round robin (Swiss plays like it). Challonge says it for the bracket; for a group the matches tell:
  // losers rounds = double, matches fed by earlier matches = single, neither = round robin.
  function formatOf(t, list, isGroup) {
    if (list.some(m => m.round < 0)) return 'double';
    const ty = String(t.tournament_type || '').toLowerCase();
    if (!isGroup && /round robin|swiss/.test(ty)) return 'rr';
    if (!isGroup && ty.includes('double')) return 'double';
    if (list.some(m => m.player1_prereq_match_id || m.player2_prereq_match_id)) return 'single';
    if (!isGroup && ty.includes('single')) return 'single';
    if (list.some(m => 'player1_prereq_match_id' in m)) return 'rr';
    // no such fields: elimination rounds halve, round robin rounds stay the same size
    const counts = [...new Set(list.map(m => m.round))].sort((x, y) => x - y).map(r => list.filter(m => m.round === r).length);
    return counts.length > 1 && counts.every((c, i) => !i || c <= Math.ceil(counts[i - 1] / 2) || (i === counts.length - 1 && c === 2)) ? 'single' : 'rr';
  }
  // round names the way start.gg writes them, and the column (round) each match is drawn in
  function analyze(t, list, isGroup) {
    const fmt = formatOf(t, list, isGroup);
    const names = new Map(), cols = new Map();
    const byRound = r => list.filter(m => m.round === r).sort((x, y) => (x.suggested_play_order || x.id) - (y.suggested_play_order || y.id));
    const wins = list.filter(m => m.round > 0).map(m => m.round), loss = list.filter(m => m.round < 0).map(m => m.round);
    const maxW = wins.length ? Math.max(...wins) : 0, minL = loss.length ? Math.min(...loss) : 0;
    const label = new Map(); // round → name
    let third = null, gfReset = null;
    if (fmt === 'rr') for (const m of list) label.set(m.round, 'Round ' + Math.abs(m.round));
    else if (fmt === 'single') {
      // the match for 3rd place sits in the final's round: both its players are semi-final losers
      const top = byRound(maxW);
      if (top.length === 2) {
        const semiLosers = new Set(byRound(maxW - 1).filter(m => m.winner_id).map(m => m.player1_id === m.winner_id ? m.player2_id : m.player1_id));
        third = top.find(m => m.player1_is_prereq_match_loser && m.player2_is_prereq_match_loser)
          || top.find(m => m.player1_id && semiLosers.has(m.player1_id) && semiLosers.has(m.player2_id))
          || top[1];
      }
      label.set(maxW, 'Final'); label.set(maxW - 1, 'Semi-Final'); label.set(maxW - 2, 'Quarter-Final');
    } else {
      // top of the winners side: rounds of a single match = Winners Final, Grand Final (and a reset in its own round)
      let chain = 0; for (let r = maxW; r > 0 && byRound(r).length === 1; r--) chain++;
      const top = byRound(maxW);
      if (top.length === 2 && byRound(maxW - 1).length === 1) { // grand final and reset share a round
        gfReset = top[1];
        label.set(maxW, 'Grand Final'); label.set(maxW - 1, 'Winners Final'); label.set(maxW - 2, 'Winners Semi-Final');
      } else if (chain >= 3) {
        label.set(maxW, 'Grand Final Reset'); label.set(maxW - 1, 'Grand Final'); label.set(maxW - 2, 'Winners Final'); label.set(maxW - 3, 'Winners Semi-Final');
      } else if (chain === 2) {
        label.set(maxW, 'Grand Final'); label.set(maxW - 1, 'Winners Final'); label.set(maxW - 2, 'Winners Semi-Final');
      } else { // a group that sends its winners-side and losers-side winners on: no grand final
        label.set(maxW, 'Winners Final'); label.set(maxW - 1, 'Winners Semi-Final');
      }
      if (minL) { label.set(minL, 'Losers Final'); label.set(minL + 1, 'Losers Semi-Final'); }
    }
    for (const m of list) {
      const r = Number(m.round) || 0;
      let name = label.get(r) || (fmt === 'double' ? (r > 0 ? 'Winners Round ' + r : 'Losers Round ' + -r) : 'Round ' + Math.abs(r));
      let col = r;
      if (m === third) { name = 'Match for 3rd Place'; col = maxW + 1; } // its own column, after the final
      if (m === gfReset) { name = 'Grand Final Reset'; col = maxW + 1; }
      names.set(m.id, name); cols.set(m.id, col);
    }
    return { fmt, name: m => names.get(m.id) || '', col: m => cols.get(m.id) ?? m.round };
  }
  // every match of the tournament → its stage's analysis
  function stagesOf(v) {
    if (v.stages) return v.stages;
    const by = new Map();
    for (const m of v.matches) { const k = m.group_id || 'final'; if (!by.has(k)) by.set(k, []); by.get(k).push(m); }
    v.stages = new Map([...by].map(([k, list]) => [String(k), { list, ...analyze(v.t, list, k !== 'final') }]));
    return v.stages;
  }

  // ---------- what startgg.js offers ----------
  async function lookup(url) {
    const id = parseUrl(url);
    if (!id) throw err('Paste a Challonge tournament link, e.g. challonge.com/my_weekly', 400);
    const { t } = await load('cg:' + id);
    const ev = { id: 'cg:' + id, name: t.game_name ? `${t.name} (${t.game_name})` : t.name || id, slug: id, game: t.game_name || '' };
    return { tournament: t.name || id, logo: '', events: [ev], event: ev };
  }

  // open sets, in play order, both players known (start.gg state numbers: 2 live, 4 ready, 1 waiting)
  async function sets(eventId) {
    const v = await load(eventId), { t, names, matches } = v;
    const stages = stagesOf(v), nameOf = m => stages.get(String(m.group_id || 'final')).name(m);
    const groupNames = groupLetters(t, matches);
    return matches
      .filter(m => m.state !== 'complete' && m.player1_id && m.player2_id)
      .sort((a, b) => (b.state === 'open') - (a.state === 'open') || (a.suggested_play_order || 1e9) - (b.suggested_play_order || 1e9))
      .slice(0, 30)
      .map(m => ({
        id: String(m.id),
        round: m.group_id ? `${groupNames.get(m.group_id) || 'Group'} · ${nameOf(m)}` : nameOf(m),
        identifier: m.identifier || '', state: m.state === 'open' ? (m.underway_at ? 2 : 4) : 1,
        bestOf: 0, stream: '',
        p1: player(names.get(m.player1_id)), p2: player(names.get(m.player2_id)),
      }));
  }
  async function entrants(eventId) {
    const { t } = await load(eventId);
    return (t.participants || []).map(x => x.participant).filter(Boolean)
      .map(p => player(p.display_name || p.name || p.username)).filter(p => p.name);
  }

  // groups (pools): a group stage's groups A, B, C… and the final stage
  function groupLetters(t, matches) {
    const ids = [...new Set(matches.map(m => m.group_id).filter(Boolean))].sort((a, b) => a - b);
    return new Map(ids.map((g, i) => [g, 'Group ' + (i < 26 ? String.fromCharCode(65 + i) : i + 1)]));
  }
  function phasesOf(v) {
    const letters = groupLetters(v.t, v.matches);
    const phases = [];
    if (letters.size) phases.push({ id: 'groups', name: 'Group stage', groups: [...letters].map(([g, n]) => ({ id: String(g), ident: n.replace('Group ', ''), name: n, phaseId: 'groups', phase: 'Group stage' })) });
    if (v.matches.some(m => !m.group_id) || !letters.size) {
      const name = letters.size ? 'Final stage' : 'Bracket';
      phases.push({ id: 'final', name, groups: [{ id: 'final', ident: '', name, phaseId: 'final', phase: name }] });
    }
    return phases;
  }
  function groupSets(v, groupId) {
    const st = stagesOf(v).get(String(groupId));
    if (!st) return [];
    return st.list.map(m => {
      const sc = scoresOf(m.scores_csv), done = m.state === 'complete';
      return {
        id: String(m.id), round: st.col(m), roundText: st.name(m), identifier: m.identifier || '',
        state: done ? 3 : m.state === 'open' && m.underway_at ? 2 : 1,
        p: [m.player1_id, m.player2_id].map((pid, i) => ({
          name: pid ? person(v.names.get(pid)).name : '',
          score: done || m.underway_at ? sc[i] : null,
          win: !!(m.winner_id && pid && m.winner_id === pid),
        })),
      };
    });
  }
  async function bracket(eventId, groupId) {
    const v = await load(eventId);
    const phases = phasesOf(v), groups = phases.flatMap(p => p.groups);
    if (!v.matches.length) throw err('This Challonge tournament has no bracket yet (start it on Challonge first).', 404);
    // default: the final stage once it has players, before that the first group
    let group = groups.find(g => g.id === String(groupId || ''));
    if (!group) {
      group = groups[groups.length - 1];
      if (groups.length > 1 && !groupSets(v, group.id).some(s => s.p.some(p => p.name))) group = groups[0];
    }
    const sets = groupSets(v, group.id), fmt = stagesOf(v).get(group.id)?.fmt || 'single';
    return { event: v.t.name || '', group, groups, phases: phases.map(p => ({ id: p.id, name: p.name, count: p.groups.length })), sets, format: fmt, ...(fmt === 'rr' ? { standings: standings(sets) } : {}) };
  }
  // round robin / Swiss table: match wins, then losses, then game difference
  function standings(sets) {
    const t = new Map(), row = n => { if (!t.has(n)) t.set(n, { name: n, w: 0, l: 0, gw: 0, gl: 0 }); return t.get(n); };
    for (const s of sets) {
      for (const p of s.p) if (p.name) row(p.name);
      if (s.state !== 3 || !s.p.some(p => p.win)) continue;
      s.p.forEach((p, i) => { if (!p.name) return; const r = row(p.name), o = s.p[1 - i]; if (p.win) r.w++; else r.l++; if (p.score > 0) r.gw += p.score; if (o.score > 0) r.gl += o.score; });
    }
    return [...t.values()].sort((a, b) => b.w - a.w || a.l - b.l || (b.gw - b.gl) - (a.gw - a.gl) || a.name.localeCompare(b.name));
  }
  // elimination group: how far each player got (still in = best), for "top N go through"
  function eliminationOrder(list, fmt) {
    const p = new Map();
    for (const x of list) for (const q of x.p) if (q.name && !p.has(q.name)) p.set(q.name, { losses: 0, out: Infinity, wins: 0 });
    const outAfter = fmt === 'double' ? 2 : 1;
    // in play order: winners rounds and losers rounds interleave, so order by how deep the round is
    const depth = x => fmt === 'double' ? (x.round > 0 ? 1000 + x.round : -x.round) : x.round;
    for (const x of [...list].sort((a, b) => depth(a) - depth(b))) {
      if (x.state !== 3 || !x.p.some(q => q.win)) continue;
      for (const q of x.p) { if (!q.name) continue; const r = p.get(q.name); if (q.win) r.wins++; else if (++r.losses === outAfter) r.out = depth(x); }
    }
    return [...p].sort((a, b) => b[1].out - a[1].out || a[1].losses - b[1].losses || b[1].wins - a[1].wins).map(([n]) => n);
  }
  async function pools(eventId, phaseId, advance) {
    const n = Number(advance) || 0;
    const v = await load(eventId);
    const phases = phasesOf(v);
    if (!v.matches.length) throw err('This Challonge tournament has no bracket yet (start it on Challonge first).', 404);
    const phase = phases.find(p => p.id === String(phaseId || '')) || phases.find(p => p.groups.length > 1) || phases[0];
    const pools = phase.groups.map(g => {
      const list = groupSets(v, g.id), s = summary(g, list), fmt = stagesOf(v).get(g.id)?.fmt;
      if (g.id !== 'final' && s.state === 'done') {
        if (fmt === 'rr') s.out = standings(list).slice(0, n || 2).map(r => r.name); // top of the table
        else if (n) s.out = eliminationOrder(list, fmt).slice(0, n); // the set number, by how far they got
        else if (fmt === 'single') { // both finalists, winner first
          const fin = list.filter(x => x.roundText === 'Final')[0];
          if (fin) s.out = [...fin.p].sort((a, b) => b.win - a.win).map(p => p.name).filter(Boolean);
        } else { // double: everyone who lost fewer than 2 sets, fewest losses first
          const lost = new Map();
          for (const x of list) for (const p of x.p) if (p.name) { lost.set(p.name, lost.get(p.name) || 0); if (x.state === 3 && !p.win && x.p.some(o => o.win)) lost.set(p.name, lost.get(p.name) + 1); }
          s.out = [...lost].filter(([, n]) => n < 2).sort((a, b) => a[1] - b[1]).map(([n]) => n);
        }
      }
      return s;
    });
    return { event: v.t.name || '', phase: { id: phase.id, name: phase.name }, phases: phases.map(p => ({ id: p.id, name: p.name, count: p.groups.length })), pools };
  }

  return { connect, status, lookup, sets, entrants, bracket, pools, isUrl, parseUrl, get connected() { return !!key; } };
};
