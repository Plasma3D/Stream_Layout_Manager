// Fake OBS (obs-websocket v5, no password) for the test suite.
// ws://127.0.0.1:<FAKE_OBS_PORT>; GET http://127.0.0.1:<port>/ dumps its state, a few GET paths change it:
//   /stream-on  /stream-off  /profile?name=…
// Env: FAKE_OBS_PORT (4466), CLIP_DIR (where "replays" are saved), SAMPLE (a video file to save as each clip),
//      CLIP_LEN (seconds a clip "plays"), VERBOSE=1 (log requests).
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const PORT = Number(process.env.FAKE_OBS_PORT) || 4466;
const CLIPS = process.env.CLIP_DIR || '.';
const log = (...a) => { if (process.env.VERBOSE) console.log(new Date().toISOString().slice(11, 23), ...a); };

const scenes = ['Game', 'Break'];
const inputs = [
  { inputName: 'Game capture', inputKind: 'game_capture' },
  { inputName: 'Transition', inputKind: 'browser_source' },
  { inputName: 'Mic/Aux', inputKind: 'wasapi_input_capture' },
];
const settings = { Transition: { url: `http://localhost:${process.env.APP_PORT || 3005}/transition.html` } };
const items = { Game: [], Break: [] }, transforms = {}, mute = { 'Mic/Aux': true };
const profiles = ['Twitch main', 'YouTube', 'Kick backup'];
const service = {
  'Twitch main': { streamServiceType: 'rtmp_common', streamServiceSettings: { service: 'Twitch', key: 'live_SECRET' } },
  YouTube: { streamServiceType: 'rtmp_common', streamServiceSettings: { service: 'YouTube - RTMPS', key: 'yt-SECRET' } },
  'Kick backup': { streamServiceType: 'rtmp_custom', streamServiceSettings: { server: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app', key: 'k-SECRET' } },
};
let current = 'Game', curTrans = 'Fade', bufferOn = false, vcamOn = false, profile = 'Twitch main', streaming = false;
let liveAt = 0, bytes = 0, frames = 0, skipped = 0, itemId = 1, clipN = 0, lastClip = '', endT = 0;
const sceneLog = [], played = [], sockets = new Set();

function frame(text) {
  const d = Buffer.from(text), n = d.length;
  const h = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255])
    : Buffer.concat([Buffer.from([0x81, 127, 0, 0, 0, 0]), Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])]);
  return Buffer.concat([h, d]);
}
const evAll = (eventType, eventData) => { for (const s of sockets) s.ev(eventType, eventData); };

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/stream-on') { streaming = true; liveAt = Date.now(); return res.end('ok'); }
  if (u.pathname === '/stream-off') { streaming = false; return res.end('ok'); }
  if (u.pathname === '/profile') { profile = u.searchParams.get('name') || profile; evAll('CurrentProfileChanged', { profileName: profile }); return res.end('ok'); }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ streaming, mute, bufferOn, current, profile, curTrans, scenes, sceneLog, played, transforms,
    items: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.map(x => x.sourceName)])), settings }));
});
srv.on('upgrade', (req, sock) => {
  const acc = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  const send = o => sock.destroyed || sock.write(frame(JSON.stringify(o)));
  sock.ev = (eventType, eventData) => { log('EVENT', eventType); send({ op: 5, d: { eventType, eventIntent: 1, eventData } }); };
  const ev = sock.ev;
  sockets.add(sock); sock.on('close', () => sockets.delete(sock));
  send({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1 } });
  let buf = Buffer.alloc(0);
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      let len = buf[1] & 127, off = 2;
      if (len === 126) { len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { len = buf.readUInt32BE(6); off = 10; }
      const mask = buf.subarray(off, off + 4); off += 4;
      if (buf.length < off + len) return;
      const op = buf[0] & 15;
      const data = Buffer.from(buf.subarray(off, off + len).map((b, i) => b ^ mask[i % 4]));
      buf = buf.subarray(off + len);
      if (op === 8) { sock.end(); return; }
      if (op !== 1) continue;
      const m = JSON.parse(data.toString());
      if (m.op === 1) { send({ op: 2, d: { negotiatedRpcVersion: 1 } }); continue; }
      if (m.op !== 6) continue;
      const { requestType: t, requestId, requestData: q = {} } = m.d;
      if (t !== 'GetSourceScreenshot' && t !== 'GetStreamStatus' && t !== 'GetStats') log('REQ', t, JSON.stringify(q));
      let r = {}, ok = true, comment;
      switch (t) {
        case 'GetSceneList': r = { currentProgramSceneName: current, scenes: scenes.map((s, i) => ({ sceneName: s, sceneIndex: scenes.length - 1 - i })) }; break;
        case 'GetCurrentProgramScene': r = { sceneName: current, currentProgramSceneName: current }; break;
        case 'SetCurrentProgramScene': current = q.sceneName; sceneLog.push(current + ' t=' + Date.now()); setTimeout(() => ev('CurrentProgramSceneChanged', { sceneName: current }), 30); break;
        case 'GetProfileList': r = { currentProfileName: profile, profiles }; break;
        case 'SetCurrentProfile': if (streaming) { ok = false; comment = 'busy'; } else { profile = q.profileName; setTimeout(() => ev('CurrentProfileChanged', { profileName: profile }), 100); } break;
        case 'GetStreamServiceSettings': r = service[profile]; break;
        case 'GetStreamStatus':
          if (streaming) { bytes += 6000 * 1000 / 8 * 2; frames += 120; if (process.env.DROPS) skipped += 5; }
          r = { outputActive: streaming, outputReconnecting: false, outputDuration: streaming ? Date.now() - liveAt : 0, outputBytes: Math.round(bytes), outputTotalFrames: frames, outputSkippedFrames: skipped, outputCongestion: 0 }; break;
        case 'GetStats': r = { cpuUsage: 12.5, outputSkippedFrames: 0, renderSkippedFrames: 0 }; break;
        case 'StartStream': streaming = true; liveAt = Date.now(); bytes = 0; frames = 0; skipped = 0; break;
        case 'StopStream': streaming = false; break;
        case 'GetRecordStatus': r = { outputActive: false }; break;
        case 'GetInputMute': r = { inputMuted: !!mute[q.inputName] }; break;
        case 'SetInputMute': mute[q.inputName] = q.inputMuted; break;
        case 'GetInputList': r = { inputs: q.inputKind ? inputs.filter(i => i.inputKind === q.inputKind) : inputs }; break;
        case 'GetInputSettings': r = { inputSettings: settings[q.inputName] || {} }; break;
        case 'SetInputSettings':
          settings[q.inputName] = { ...(settings[q.inputName] || {}), ...q.inputSettings };
          if (q.inputSettings.local_file) played.push({ file: path.basename(q.inputSettings.local_file), speed: q.inputSettings.speed_percent, t: Date.now() });
          break;
        case 'GetReplayBufferStatus': r = { outputActive: bufferOn }; break;
        case 'StartReplayBuffer': bufferOn = true; break;
        case 'SaveReplayBuffer': {
          lastClip = path.join(CLIPS, 'Replay 2026-12-14 14-00-' + String(++clipN).padStart(2, '0') + (process.env.SAMPLE ? path.extname(process.env.SAMPLE) : '.mkv'));
          fs.writeFileSync(lastClip, process.env.SAMPLE ? fs.readFileSync(process.env.SAMPLE) : 'fake video ' + clipN);
          const p = lastClip; setTimeout(() => ev('ReplayBufferSaved', { savedReplayPath: p }), 300); break;
        }
        case 'GetLastReplayBufferReplay': r = { savedReplayPath: lastClip }; break;
        case 'TriggerMediaInputAction': {
          const s = settings[q.inputName] || {}, sp = s.speed_percent || 100, file = s.local_file;
          clearTimeout(endT); endT = setTimeout(() => { if ((settings[q.inputName] || {}).local_file === file) ev('MediaInputPlaybackEnded', { inputName: q.inputName }); }, Number(process.env.CLIP_LEN || 3) * 1000 * 100 / sp);
          break;
        }
        case 'SetMediaInputCursor': played.push({ seek: q.mediaCursor, t: Date.now() }); break;
        case 'GetMediaInputStatus': r = { mediaState: 'OBS_MEDIA_STATE_PLAYING', mediaDuration: Number(process.env.CLIP_LEN || 3) * 1000, mediaCursor: 0 }; break;
        case 'CreateScene':
          if (scenes.includes(q.sceneName) || inputs.some(i => i.inputName === q.sceneName)) { ok = false; comment = 'name taken'; break; }
          scenes.unshift(q.sceneName); items[q.sceneName] = []; setTimeout(() => ev('SceneListChanged', {}), 30); break;
        case 'CreateInput':
          if (scenes.includes(q.inputName) || inputs.some(i => i.inputName === q.inputName)) { ok = false; comment = 'name taken'; break; }
          inputs.push({ inputName: q.inputName, inputKind: q.inputKind }); settings[q.inputName] = q.inputSettings;
          r = { sceneItemId: itemId++ }; items[q.sceneName].push({ sourceName: q.inputName, sceneItemId: r.sceneItemId });
          setTimeout(() => ev('InputCreated', { inputName: q.inputName }), 30); break;
        case 'CreateSceneItem': r = { sceneItemId: itemId++ }; items[q.sceneName].push({ sourceName: q.sourceName, sceneItemId: r.sceneItemId }); break;
        case 'GetSceneItemList': r = { sceneItems: (items[q.sceneName] || []).map((x, i) => ({ ...x, sceneItemIndex: i, inputKind: (inputs.find(n => n.inputName === x.sourceName) || {}).inputKind })) }; break;
        case 'SetSceneItemTransform': transforms[q.sceneItemId] = q.sceneItemTransform; break;
        case 'SetSceneItemIndex': { const L = items[q.sceneName]; const i = L.findIndex(x => x.sceneItemId === q.sceneItemId); const [x] = L.splice(i, 1); L.splice(q.sceneItemIndex, 0, x); break; }
        case 'GetVideoSettings': r = { baseWidth: 1920, baseHeight: 1080, outputWidth: 1920, outputHeight: 1080 }; break;
        case 'GetSceneTransitionList': r = { currentSceneTransitionName: curTrans, transitions: [{ transitionName: 'Fade', transitionKind: 'fade_transition' }, { transitionName: 'Cut', transitionKind: 'cut_transition' }] }; break;
        case 'SetCurrentSceneTransition': curTrans = q.transitionName; break;
        case 'GetVirtualCamStatus': r = { outputActive: vcamOn }; break;
        case 'StartVirtualCam': vcamOn = true; break;
        case 'StopVirtualCam': vcamOn = false; break;
        case 'GetSourceScreenshot': r = { imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }; break;
        default: ok = false; comment = 'fake OBS: not supported';
      }
      send({ op: 7, d: { requestType: t, requestId, requestStatus: { result: ok, code: ok ? 100 : 204, comment }, responseData: r } });
    }
  });
  sock.on('error', () => { });
});
srv.listen(PORT, '127.0.0.1', () => log('fake OBS on ws://127.0.0.1:' + PORT));
