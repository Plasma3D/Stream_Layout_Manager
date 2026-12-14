/* Auto score: reads SF6's own HUD from an OBS source and adds games to the score.
   - Health bars (y 70-88): a K.O. leaves one bar empty while the other still has health.
   - Round pips (next to the timer): a newly filled pip also marks a round win (catches time-outs).
   - Timer (purple digits): tells us the fight HUD is on screen at all.
   Two round wins = one game. When it can't be sure, it asks instead of guessing.
   All coordinates are for a 1920x1080 frame and are scaled to the screenshot size. */
(function () {
  'use strict';

  // ---------------- frame analysis ----------------
  const R = {
    hp1: [215, 70, 870, 88], hp2: [1090, 70, 1570, 88],
    pip1: [760, 30, 842, 52], pip2: [1078, 30, 1162, 52],
    timer: [915, 50, 1005, 125],
  };
  // Health = strongly coloured pixels, whatever the colour (pink, blue, low-health yellow...).
  // The empty track is semi-transparent grey: dark on dark stages, but up to ~110 bright on bright
  // stages, always dull (channel spread < 30). Only a bar with no vivid colour left is a K.O.
  const isLit = (r, g, b) => { const mx = Math.max(r, g, b); return mx >= 120 && mx - Math.min(r, g, b) >= 70; };
  const isPurple = (r, g, b) => b >= 110 && r >= 90 && g < 0.7 * Math.min(r, b); // pips + timer

  const PIP_ON = 0.05; // lit pip reads 0.10-0.14, empty reads 0
  function analyze(data, w, h) {
    const sx = w / 1920, sy = h / 1080;
    const box = ([x0, y0, x1, y1]) => [Math.round(x0 * sx), Math.round(y0 * sy), Math.max(Math.round(x0 * sx) + 1, Math.round(x1 * sx)), Math.max(Math.round(y0 * sy) + 1, Math.round(y1 * sy))];
    const px = (x, y) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
    function frac([x0, y0, x1, y1], test) {
      let n = 0, hit = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { n++; if (test(...px(x, y))) hit++; }
      return n ? hit / n : 0;
    }
    function bar(b, test) { // share of columns that are mostly "filled" colour
      const [x0, y0, x1, y1] = box(b); let cols = 0, full = 0;
      for (let x = x0; x < x1; x++) {
        let hit = 0; for (let y = y0; y < y1; y++) if (test(...px(x, y))) hit++;
        cols++; if (hit >= (y1 - y0) / 2) full++;
      }
      return cols ? full / cols : 0;
    }
    const timer = frac(box(R.timer), isPurple);
    const res = {
      hud: timer > 0.08,
      hp: [bar(R.hp1, isLit), bar(R.hp2, isLit)],
      pipF: [frac(box(R.pip1), isPurple), frac(box(R.pip2), isPurple)],
      timer,
    };
    res.pips = res.pipF.map(f => f > PIP_ON ? 1 : 0);
    return res;
  }

  // ---------------- round / game tracking ----------------
  // feed() one analysis per sample (~4 per second). Events:
  //   onRound(side, wins)  a round went to side (0 = left / P1, 1 = right / P2)
  //   onGame(side)         side won the game (2 rounds)
  //   onUnsure(wins)       back from the result screen, but the last game was never decided
  function createTracker({ onRound, onGame, onUnsure, onFight, need = 3, away = 24 }) {
    // away: samples without the fight HUD (~6 s) that mean we left the match (result screen, menus)
    const T = { wins: [0, 0], lock: true, pips: [0, 0], fullN: 0, ko: null, koN: 0, pipC: null, pipN: 0, goneN: 0, checkNew: false };
    function award(side) {
      T.lock = true; T.ko = null; T.koN = 0;
      T.wins[side]++;
      if (T.wins[side] >= 2) { T.wins = [0, 0]; onGame && onGame(side); }
      else onRound && onRound(side, T.wins.slice());
    }
    function feed(s) {
      if (!s || !s.hud) {
        T.ko = null; T.koN = 0; T.fullN = 0;
        if (++T.goneN === away) T.checkNew = true; // long gap: next fight may be a new game
        return;
      }
      T.goneN = 0;
      const full = s.hp[0] > 0.85 && s.hp[1] > 0.85;
      // unlock once a new round starts (both bars full for a moment)
      T.fullN = full ? T.fullN + 1 : 0;
      if (T.lock && T.fullN >= need) { T.lock = false; onFight && onFight(); }
      // back from a long gap (result screen / rematch): with no lit pips it is a new game.
      // If rounds were still counted, the last game ended without a K.O. we could see
      // (e.g. a final-round time-out), so ask. Lit pips = same game resumed (e.g. a pause).
      if (T.checkNew && T.fullN >= need) {
        T.checkNew = false;
        if (!s.pips[0] && !s.pips[1]) {
          T.pips = [0, 0];
          if (T.wins[0] || T.wins[1]) { const w = T.wins.slice(); T.wins = [0, 0]; onUnsure && onUnsure(w); }
        }
      }
      // pips: a newly lit pip (stable) is a round win (catches time-outs). Pips only count up
      // inside a game, so pips hidden by round intros or menus never count twice. Rounds are
      // never taken away because a pip is missing: K.O.s are counted from the health bars alone.
      const pk = s.pips.join();
      if (pk === T.pipC) T.pipN++; else { T.pipC = pk; T.pipN = 1; }
      if (T.pipN === need) {
        const prev = T.pips; T.pips = prev.map((v, i) => Math.max(v, s.pips[i]));
        // only when the pips show MORE rounds than already counted (a K.O. may have counted it)
        if (!T.lock) for (const side of [0, 1]) if (T.pips[side] > prev[side] && T.pips[side] > T.wins[side]) { award(side); break; }
      }
      if (T.lock) return;
      // K.O.: one bar empty while the other still has health (double K.O. is ignored)
      const ko = s.hp[0] < 0.02 && s.hp[1] > 0.04 ? 1 : s.hp[1] < 0.02 && s.hp[0] > 0.04 ? 0 : null;
      if (ko !== null && ko === T.ko) T.koN++; else { T.ko = ko; T.koN = ko === null ? 0 : 1; }
      if (T.ko !== null && T.koN >= need) award(T.ko);
    }
    return { feed, state: T, reset() { T.wins = [0, 0]; T.pips = [0, 0]; T.lock = true; T.ko = null; T.koN = 0; T.checkNew = false; } };
  }

  // ---------------- OBS WebSocket (v5, built into OBS 28+) ----------------
  async function sha256b64(s) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return btoa(String.fromCharCode(...new Uint8Array(d)));
  }
  function connectObs(url, password) {
    return new Promise((resolve, reject) => {
      let ws; try { ws = new WebSocket(url); } catch (e) { return reject(e); }
      const pending = new Map(); let id = 0, ready = false;
      const client = {
        ws,
        call(type, data) {
          return new Promise((res, rej) => {
            if (ws.readyState !== 1) return rej(new Error('Not connected to OBS'));
            const requestId = String(++id);
            pending.set(requestId, { res, rej });
            ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId, requestData: data || {} } }));
            setTimeout(() => { if (pending.delete(requestId)) rej(new Error('OBS did not answer')); }, 5000);
          });
        },
        close() { try { ws.close(); } catch { } },
        onclose: null,
        onevent: null, // (eventType, eventData)
      };
      ws.onmessage = async ev => {
        const m = JSON.parse(ev.data);
        if (m.op === 0) { // Hello
          const d = { rpcVersion: 1, eventSubscriptions: 2 | 4 | 64 | 256 }; // config (profile changed), scenes, outputs (replay saved), media inputs (clip ended)
          if (m.d.authentication) {
            if (!password) { ws.close(); return reject(new Error('OBS needs the WebSocket password')); }
            const secret = await sha256b64(password + m.d.authentication.salt);
            d.authentication = await sha256b64(secret + m.d.authentication.challenge);
          }
          ws.send(JSON.stringify({ op: 1, d }));
        } else if (m.op === 2) { ready = true; resolve(client); }
        else if (m.op === 5) { client.onevent && client.onevent(m.d.eventType, m.d.eventData || {}); }
        else if (m.op === 7) {
          const p = pending.get(m.d.requestId); if (!p) return; pending.delete(m.d.requestId);
          if (m.d.requestStatus.result) p.res(m.d.responseData || {}); else p.rej(new Error(m.d.requestStatus.comment || 'OBS request failed'));
        }
      };
      ws.onerror = () => { if (!ready) reject(new Error('Could not reach OBS. Is the WebSocket server on?')); };
      ws.onclose = ev => {
        for (const p of pending.values()) p.rej(new Error('OBS disconnected')); pending.clear();
        if (!ready) reject(new Error(ev.code === 4009 ? 'Wrong OBS WebSocket password' : 'OBS closed the connection'));
        else client.onclose && client.onclose();
      };
    });
  }

  // grab a frame of an OBS source and analyse it
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  async function analyzeUrl(src) {
    const img = new Image(); img.src = src; await img.decode();
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    return analyze(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  }
  async function grab(client, sourceName) {
    const r = await client.call('GetSourceScreenshot', { sourceName, imageFormat: 'jpg', imageWidth: 960, imageHeight: 540, imageCompressionQuality: 80 });
    return analyzeUrl(r.imageData);
  }

  window.AutoScore = { analyze, analyzeUrl, createTracker, connectObs, grab };
})();
