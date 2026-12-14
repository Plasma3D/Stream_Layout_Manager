// (--online) A YouTube channel link finds its live video.
module.exports = {
  name: 'YouTube channel → live chat (online)',
  online: true,
  async run(t) {
    const r = await t.P.ev(`fetch('/api/ytlive?c=' + encodeURIComponent('@LofiGirl')).then(r => r.json())`);
    t.check('finds the live video of @LofiGirl', /^[\w-]{11}$/.test(r.videoId || ''), r);
    const bad = await t.P.ev(`fetch('/api/ytlive?c=' + encodeURIComponent('../etc')).then(r => r.status)`);
    t.check('refuses anything that is not a channel', bad === 400, bad);
  },
};
