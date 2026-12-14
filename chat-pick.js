/* Alt+click a chat message (Twitch / YouTube / Kick chat in the Chat column): it is sent to the panel,
   which shows it on stream. main.js runs this inside the chat frame (only on those sites); it only
   reads the clicked message and posts it to the parent page. Exported as a string for executeJavaScript. */
module.exports = `(() => {
  if (window.__slmPick) return; window.__slmPick = true;
  const host = location.hostname;
  const platform = /twitch/.test(host) ? 'twitch' : /youtube/.test(host) ? 'youtube' : /kick/.test(host) ? 'kick' : '';
  const ROW = {
    twitch: '.chat-line__message, [data-a-target="chat-line-message"]',
    youtube: 'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer',
    kick: '[data-chat-entry], .chat-entry, [data-index] > div',
  }[platform];
  const AUTHOR = {
    twitch: '.chat-author__display-name, [data-a-target="chat-message-username"]',
    youtube: '#author-name',
    kick: '.chat-entry-username, button[title], [class*="username"]',
  }[platform];
  const BODY = {
    twitch: '[data-a-target="chat-line-message-body"], .message',
    youtube: '#message',
    kick: '.chat-entry-content, [class*="content"]',
  }[platform];
  // text with emotes as their names
  const textOf = el => {
    let s = '';
    const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) s += c.nodeValue; else if (c.tagName === 'IMG') s += c.alt ? ' ' + c.alt + ' ' : ''; else if (c.nodeType === 1) walk(c); } };
    walk(el); return s.replace(/\\s+/g, ' ').trim();
  };
  const css = document.createElement('style');
  css.textContent = 'html.slm-alt ' + ROW.split(',').join(':hover, html.slm-alt ') + ':hover { outline: 2px solid #ffd600 !important; outline-offset: -2px; cursor: pointer !important; }';
  (document.head || document.documentElement).append(css);
  const alt = e => document.documentElement.classList.toggle('slm-alt', !!e.altKey);
  addEventListener('mousemove', alt, true); addEventListener('keydown', alt, true); addEventListener('keyup', alt, true);
  addEventListener('blur', () => document.documentElement.classList.remove('slm-alt'));
  addEventListener('click', e => {
    if (!e.altKey) return;
    const row = e.target.closest && e.target.closest(ROW);
    if (!row) return;
    e.preventDefault(); e.stopPropagation();
    const a = row.querySelector(AUTHOR), b = row.querySelector(BODY);
    let author = a ? a.textContent.trim() : '', text = b ? textOf(b) : textOf(row);
    if (!b && author && text.startsWith(author)) text = text.slice(author.length).replace(/^[:\\s]+/, '');
    const color = a ? getComputedStyle(a).color : '';
    if (!text) return;
    parent.postMessage({ slmChat: { platform, author: author.slice(0, 40), text: text.slice(0, 300), color } }, '*');
    row.animate([{ background: 'rgba(255,214,0,.35)' }, { background: 'transparent' }], { duration: 900 });
  }, true);
})();`;
