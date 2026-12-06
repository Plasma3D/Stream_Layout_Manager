// Chat sign-in window only: turn passkeys off. Twitch (and others) ask
// Windows for a passkey / security key as soon as the login page opens;
// answering "not allowed" makes the page fall back to the password form.
const { webFrame } = require('electron');
webFrame.executeJavaScript(`(() => {
  const c = navigator.credentials; if (!c) return;
  const no = () => Promise.reject(new DOMException('Passkeys are off in this window', 'NotAllowedError'));
  const get = c.get.bind(c), create = c.create.bind(c);
  c.get = o => (o && o.publicKey ? no() : get(o));
  c.create = o => (o && o.publicKey ? no() : create(o));
  if (window.PublicKeyCredential) {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false;
  }
})()`);
