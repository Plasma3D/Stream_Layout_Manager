/* Stream view (desktop app): two optional columns next to the panel
   - Preview: what OBS is sending out (the program scene), grabbed over the
     OBS Virtual Camera (smooth, 30-60 fps), or screenshots over the OBS WebSocket
     link the OBS tab already keeps open (~10 frames a second).
   - Chat: the stream chat (Twitch channel name, or a YouTube live / Kick link).
   Turning a column on widens the window; turning both off brings it back. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  if (!document.body.classList.contains('app')) return;
  const KEY = 'sf6ov:view';
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { cfg = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { } };

  const PANEL_W = 420, CHAT_W = 340;
  const el = { bPrev: $('#viewPreview'), bChat: $('#viewChat'), prev: $('#svPreview'), chat: $('#svChat'), img: $('#svImg'), empty: $('#svEmpty'),
    scene: $('#svScene'), fps: $('#svFps'), form: $('#svChatForm'), input: $('#svChatIn'), frame: $('#svChatFrame'), chatEmpty: $('#svChatEmpty') };

  function layout(resize) {
    const p = !!cfg.preview, c = !!cfg.chat;
    document.body.classList.toggle('sv-on', p || c);
    document.body.classList.toggle('sv-p', p);
    document.body.classList.toggle('sv-c', c);
    el.prev.hidden = !p; el.chat.hidden = !c;
    el.bPrev.classList.toggle('on', p); el.bChat.classList.toggle('on', c);
    if (resize && window.sf6app) {
      const avail = screen.availWidth || 1920;
      window.sf6app.setWidth(p && c ? Math.min(avail, 1760) : p ? Math.min(avail, 1400) : c ? (cfg.panelW || PANEL_W) + (cfg.chatW || CHAT_W) : 480);
    }
    if (p) runPreview(); else stopPreview();
    if (c) loadChat();
  }
  // ---------- drag the column borders to resize (saved) ----------
  const shell = document.querySelector('.shell');
  const clampW = () => {
    const W = innerWidth, fit = (v, min) => Math.round(Math.max(min, Math.min(W - 300, v)));
    shell.style.setProperty('--panelW', fit(cfg.panelW || PANEL_W, 340) + 'px');
    shell.style.setProperty('--chatW', fit(cfg.chatW || CHAT_W, 240) + 'px');
  };
  function splitter(host, side) {
    const h = document.createElement('div');
    h.className = 'sv-split'; h.title = 'Drag to resize';
    host.prepend(h);
    h.addEventListener('pointerdown', e => {
      e.preventDefault(); h.setPointerCapture(e.pointerId);
      h.classList.add('drag'); document.body.classList.add('sv-drag');
      // the chat border belongs to the panel too when the preview is off
      const panel = side === 'panel' || !cfg.preview;
      const move = ev => {
        const lim = v => Math.round(Math.max(panel ? 340 : 240, Math.min(innerWidth - 300, v)));
        if (panel) cfg.panelW = lim(ev.clientX); else cfg.chatW = lim(innerWidth - ev.clientX);
        clampW();
      };
      const up = () => {
        h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
        h.classList.remove('drag'); document.body.classList.remove('sv-drag'); save();
      };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
    h.addEventListener('dblclick', () => { if (side === 'panel' || !cfg.preview) cfg.panelW = PANEL_W; else cfg.chatW = CHAT_W; clampW(); save(); });
  }
  splitter(el.prev, 'panel'); splitter(el.chat, 'chat');
  clampW(); addEventListener('resize', clampW);

  el.bPrev.addEventListener('click', () => { cfg.preview = !cfg.preview; save(); layout(true); });
  el.bChat.addEventListener('click', () => { cfg.chat = !cfg.chat; save(); layout(true); });

  // ---------- preview: OBS program output ----------
  // Smooth (default): OBS's Virtual Camera shows the program output as real video (30-60 fps,
  // almost free for OBS). The app turns the virtual camera on if it is off, and off again when
  // the preview closes. Without it (turned off, or not found): screenshots over the OBS
  // WebSocket, ~10 a second, so OBS isn't slowed down while streaming.
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const screenBox = $('#svScreen'), vid = $('#svVid'), modeBtn = $('#svMode');
  let runId = 0, frames = 0, fpsT = 0;
  let vc = null, vcOurs = false, vcFail = '', vcFailObs = null, vcFrames = 0, vcT = 0, vcCb = 0, vcGen = 0;
  function renderMode() {
    const smooth = cfg.smooth !== false;
    modeBtn.classList.toggle('on', smooth && !vcFail);
    modeBtn.classList.toggle('warn', smooth && !!vcFail);
    modeBtn.textContent = smooth ? (vcFail ? 'Smooth: off' : 'Smooth') : '10 fps';
    modeBtn.title = smooth
      ? (vcFail ? 'Smooth preview not available: ' + vcFail + '. Showing 10 fps instead. Click to switch to 10 fps.' : 'Smooth preview through OBS Virtual Camera. Click to use 10 fps screenshots instead (keeps the virtual camera free).')
      : 'Preview from screenshots, about 10 a second. Click for a smooth preview through OBS Virtual Camera.';
  }
  modeBtn.addEventListener('click', () => { cfg.smooth = cfg.smooth === false; save(); vcFail = ''; stopVc(); renderMode(); if (cfg.preview) runPreview(); });
  function countFrames(gen) {
    const tick = () => { if (gen !== vcGen || !vc) return; vcFrames++; vcCb = vid.requestVideoFrameCallback(tick); };
    vcCb = vid.requestVideoFrameCallback(tick);
  }
  async function startVc(obs) {
    const st = await obs.call('GetVirtualCamStatus').catch(() => { throw new Error('this OBS has no virtual camera'); });
    if (!st.outputActive) { await obs.call('StartVirtualCam'); vcOurs = true; await sleep(1500); }
    const find = async () => (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'videoinput' && /obs virtual cam/i.test(d.label));
    let cam = await find();
    if (!cam) throw new Error('OBS Virtual Camera was not found on this PC');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false,
      video: { deviceId: { exact: cam.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } } });
    vc = stream; vid.srcObject = stream;
    stream.getVideoTracks()[0].addEventListener('ended', () => { if (vc === stream) { vc = null; vid.srcObject = null; } });
    await vid.play();
    vcFrames = 0; vcT = performance.now(); countFrames(++vcGen);
  }
  function stopVc() {
    vcGen++; if (vcCb && vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(vcCb); vcCb = 0;
    if (vc) vc.getTracks().forEach(t => t.stop());
    vc = null; vid.srcObject = null; screenBox.classList.remove('vc');
    const obs = window.SF6Actions.obs && window.SF6Actions.obs();
    if (vcOurs && obs) obs.call('StopVirtualCam').catch(() => { });
    vcOurs = false;
  }
  function stopPreview() { runId++; el.img.removeAttribute('src'); el.fps.textContent = ''; stopVc(); }
  addEventListener('beforeunload', stopVc); // app closing: turn off the virtual camera we turned on
  function runPreview() {
    const id = ++runId;
    renderMode();
    (async () => {
      while (id === runId) {
        const t0 = performance.now();
        const obs = window.SF6Actions.obs && window.SF6Actions.obs();
        const scene = window.SF6Actions.programScene && window.SF6Actions.programScene();
        if (!obs || !scene || document.hidden) {
          if (!obs) { el.prev.classList.add('off'); el.scene.textContent = ''; el.fps.textContent = ''; if (vc) { vc.getTracks().forEach(t => t.stop()); vc = null; vid.srcObject = null; screenBox.classList.remove('vc'); } vcOurs = false; }
          await sleep(800); continue;
        }
        // smooth: OBS Virtual Camera (tried again after OBS reconnects)
        if (vcFail && vcFailObs !== obs) { vcFail = ''; renderMode(); }
        if (cfg.smooth !== false && !vcFail) {
          if (!vc) {
            el.fps.textContent = 'starting…';
            try { await startVc(obs); }
            catch (e) { vcFail = e.message || 'no virtual camera'; vcFailObs = obs; stopVc(); renderMode(); continue; }
            if (id !== runId) { stopVc(); return; }
          }
          screenBox.classList.add('vc');
          el.prev.classList.remove('off');
          el.scene.textContent = scene;
          const now = performance.now();
          if (now - vcT > 900) { el.fps.textContent = Math.round(vcFrames * 1000 / (now - vcT)) + ' fps'; vcFrames = 0; vcT = now; }
          await sleep(500); continue;
        }
        screenBox.classList.remove('vc');
        try {
          // grab at the size it is shown (sharp, but no bigger than 1280 wide)
          const box = el.img.parentElement;
          const w = Math.max(320, Math.min(1280, Math.round(Math.min(box.clientWidth, box.clientHeight * 16 / 9) * (devicePixelRatio || 1)))) & ~1;
          const r = await obs.call('GetSourceScreenshot', { sourceName: scene, imageFormat: 'jpg', imageWidth: w, imageHeight: Math.round(w * 9 / 16) & ~1, imageCompressionQuality: 75 });
          if (id !== runId) return;
          el.img.src = r.imageData;
          el.prev.classList.remove('off');
          el.scene.textContent = scene;
          frames++;
          if (t0 - fpsT > 1000) { el.fps.textContent = Math.round(frames * 1000 / (t0 - fpsT || 1)) + ' fps'; frames = 0; fpsT = t0; }
        } catch (e) {
          el.scene.textContent = scene + ' · no picture';
          await sleep(1000);
        }
        await sleep(Math.max(0, 100 - (performance.now() - t0)));
      }
    })();
  }

  // ---------- chat ----------
  // Twitch embed needs the page's host as "parent"; YouTube needs embed_domain
  function chatUrl(v) {
    v = (v || '').trim();
    if (!v) return '';
    const host = location.hostname || 'localhost';
    let m;
    if ((m = v.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|live_chat\?(?:.*&)?v=)|youtu\.be\/)([\w-]{11})/i)))
      return `https://www.youtube.com/live_chat?v=${m[1]}&embed_domain=${host}&dark_theme=1`;
    if ((m = v.match(/kick\.com\/(?:popout\/)?([\w-]+)/i))) return `https://kick.com/popout/${m[1]}/chat`;
    if ((m = v.match(/twitch\.tv\/(?:popout\/|embed\/)?([\w]+)/i))) v = m[1];
    if (/^[\w]{2,30}$/.test(v)) return `https://www.twitch.tv/embed/${v.toLowerCase()}/chat?parent=${host}&darkpopout`;
    if (/^https:\/\//i.test(v)) return v; // any other chat page
    return '';
  }
  let loaded = '', ytReq = 0;
  const HELP = el.chatEmpty.innerHTML;
  // a YouTube channel (…/@name, …/channel/UC…, or @name): its chat is the one of the stream that is live now
  const ytChannel = v => { const m = String(v || '').trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/)?(@[\w.-]{3,30}|channel\/UC[\w-]{22})\/?(?:live|streams|featured)?\/?$/i); return m ? m[1] : ''; };
  async function loadYt(ch) {
    const id = ++ytReq;
    el.frame.hidden = true; el.chatEmpty.hidden = false; el.chatEmpty.textContent = 'Finding the live stream on ' + ch.replace(/^channel\//, '') + '…';
    let j = {};
    try { j = await (await fetch('/api/ytlive?c=' + encodeURIComponent(ch))).json(); } catch { }
    if (id !== ytReq) return;
    if (!j.videoId) {
      el.chatEmpty.innerHTML = '';
      const p = document.createElement('span'); p.textContent = (j.error || 'Not live right now') + '. ';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = 'Try again';
      b.addEventListener('click', () => { loaded = ''; loadChat(); });
      el.chatEmpty.append(p, b); loaded = ''; return;
    }
    const url = chatUrl('https://www.youtube.com/watch?v=' + j.videoId);
    loaded = 'yt:' + ch; el.chatEmpty.hidden = true; el.frame.hidden = false; el.frame.src = url;
  }
  function loadChat() {
    const yt = ytChannel(cfg.chatSrc);
    if (yt) { if (loaded !== 'yt:' + yt) loadYt(yt); return; }
    ytReq++;
    const url = chatUrl(cfg.chatSrc);
    el.chatEmpty.innerHTML = HELP;
    el.chatEmpty.hidden = !!url;
    el.frame.hidden = !url;
    if (url && url !== loaded) { loaded = url; el.frame.src = url; }
    if (!url) loaded = '';
  }
  // sign in: opens the platform's login page in an app window; closing it reloads the chat
  function loginUrl() {
    const url = ytChannel(cfg.chatSrc) ? 'https://www.youtube.com/' : chatUrl(cfg.chatSrc);
    if (/youtube\.com/.test(url)) return 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F';
    if (/kick\.com/.test(url)) return 'https://kick.com/';
    return 'https://www.twitch.tv/login';
  }
  $('#svLogin').addEventListener('click', () => window.sf6app && window.sf6app.openLogin && window.sf6app.openLogin(loginUrl()));
  if (window.sf6app && window.sf6app.onLoginDone) window.sf6app.onLoginDone(() => { if (loaded) { el.frame.src = 'about:blank'; setTimeout(() => { el.frame.src = loaded; }, 50); } });
  el.input.value = cfg.chatSrc || '';
  el.form.addEventListener('submit', e => {
    e.preventDefault();
    const v = el.input.value.trim();
    if (v && !chatUrl(v) && !ytChannel(v)) { el.chatEmpty.hidden = false; el.chatEmpty.textContent = 'That is not a Twitch channel, or a YouTube / Kick link.'; return; }
    cfg.chatSrc = v; save(); loaded = ''; loadChat();
  });

  // a chat message Alt+clicked in the chat frame (chat-pick.js) → on stream for a few seconds
  window.addEventListener('message', e => {
    if (e.source !== el.frame.contentWindow || !e.data || typeof e.data.slmChat !== 'object') return;
    const m = e.data.slmChat, str = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const text = str(m.text, 300); if (!text) return;
    const st = (window.Sync && Sync.state) || {}, secs = Number(st.chatmsg && st.chatmsg.secs) || 12;
    const msg = { author: str(m.author, 40), text, platform: str(m.platform, 10), color: /^rgb\(\d+, \d+, \d+\)$/.test(m.color) ? m.color : '', id: Date.now(), until: Date.now() + secs * 1000 };
    Sync.update({ chatmsg: msg });
    window.SF6Actions.toast(`On stream for ${secs} s: ${msg.author ? msg.author + ': ' : ''}${text.slice(0, 60)}`, 3000);
  });
  // Stream channels (stream-channels.js): the OBS profile changed → its chat
  window.SF6Actions.setChat = v => {
    v = String(v || '').trim();
    if (!v || v === cfg.chatSrc) return;
    if (!chatUrl(v) && !ytChannel(v)) return;
    cfg.chatSrc = v; el.input.value = v; save(); loaded = ''; loadChat();
  };
  // layout presets (Settings tab): read / set the columns without touching the window size
  window.SF6Actions.getView = () => ({ preview: !!cfg.preview, chat: !!cfg.chat, panelW: cfg.panelW, chatW: cfg.chatW });
  window.SF6Actions.applyView = v => {
    cfg.preview = !!v.preview; cfg.chat = !!v.chat;
    if (v.panelW) cfg.panelW = v.panelW; if (v.chatW) cfg.chatW = v.chatW;
    save(); clampW(); layout(false);
  };
  // reopened with a column on: widen the window again (not when the app restored its saved size)
  layout(!/[?&]restored=1/.test(location.search) && !!(cfg.preview || cfg.chat));
})();
