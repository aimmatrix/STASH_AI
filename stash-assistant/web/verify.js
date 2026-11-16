// The /verify/<token> page's script (security run S4.1, server/verifyRoutes.ts). Served same-origin from /assets/verify.js only with
// PASSKEY_ENABLED=1; the page has no inline script. It reads the token from the address, asks the server for the options, hands them
// to the phone's own Face ID / fingerprint sheet and sends back what the phone made. It keeps nothing: no storage, no cookies.
(function () {
  'use strict';
  var token = (location.pathname.split('/')[2] || '');
  var go = document.getElementById('go');
  var lead = document.getElementById('lead');
  var MSGS = ['msg-done', 'msg-step', 'msg-wait-added', 'msg-wait-young', 'msg-tip-whatsapp', 'msg-tip-imessage', 'msg-failed', 'msg-nosupport', 'msg-unavailable', 'msg-full', 'msg-error', 'msg-dead', 'msg-busy', 'msg-reveal', 'msg-export', 'msg-export-limit'];

  function show(id) {
    for (var i = 0; i < MSGS.length; i++) {
      var el = document.getElementById(MSGS[i]);
      if (el) el.hidden = MSGS[i] !== id;
    }
  }
  function finish(id) {
    show(id);
    if (go) go.hidden = true;
    if (lead) lead.hidden = true;
  }
  // Security S4.4: a locked topic's answer, shown only after the check passed. Text only (never parsed as HTML), one paragraph per line.
  function reveal(text) {
    var box = document.getElementById('msg-reveal');
    if (!box) return finish('msg-done');
    while (box.firstChild) box.removeChild(box.firstChild);
    String(text).split('\n').forEach(function (line) {
      var p = document.createElement('p');
      p.textContent = line;
      box.appendChild(p);
    });
    finish('msg-reveal');
  }
  // Security S6.1: an export check passed. The file came in this answer only; it is offered as one download (the person taps it), made
  // in the page from the text it was sent as (a Blob): nothing is stored and nothing is fetched again.
  function download(file) {
    var a = document.getElementById('export-link');
    if (!a || !file || typeof file.json !== 'string' || !window.Blob || !window.URL || typeof URL.createObjectURL !== 'function') return finish('msg-error');
    var url = URL.createObjectURL(new Blob([file.json], { type: 'application/json' }));
    a.setAttribute('href', url);
    if (typeof file.name === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(file.name)) a.setAttribute('download', file.name);
    finish('msg-export');
  }
  function retry(id) {
    show(id);
    if (go) go.disabled = false;
  }

  if (!go) return;
  // No passkey support at all: one line and the fallback (the phone's own sheet cannot open here).
  if (!window.PublicKeyCredential || !navigator.credentials || typeof navigator.credentials.create !== 'function') {
    finish('msg-nosupport');
    return;
  }

  function toBuf(s) {
    var b64 = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  function toB64(buf) {
    var bytes = new Uint8Array(buf);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function post(path, body) {
    return fetch('/verify/' + encodeURIComponent(token) + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      credentials: 'same-origin',
      cache: 'no-store',
      // The page itself is no-referrer; a no-referrer POST would send "Origin: null", which the server refuses.
      referrerPolicy: 'same-origin',
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j || {} }; });
    });
  }
  function creds(list) {
    return (list || []).map(function (c) { return { type: 'public-key', id: toBuf(c.id) }; });
  }

  function create(o) {
    return navigator.credentials.create({ publicKey: {
      challenge: toBuf(o.challenge),
      rp: o.rp,
      user: { id: toBuf(o.user.id), name: o.user.name, displayName: o.user.displayName },
      pubKeyCredParams: o.pubKeyCredParams,
      timeout: o.timeout,
      authenticatorSelection: o.authenticatorSelection,
      attestation: o.attestation,
      excludeCredentials: creds(o.excludeCredentials),
    } }).then(function (cred) {
      var res = cred && cred.response;
      if (!res || typeof res.getPublicKey !== 'function' || typeof res.getAuthenticatorData !== 'function') return null;
      var key = res.getPublicKey();
      if (!key) return null;
      return {
        id: toB64(cred.rawId),
        publicKey: toB64(key),
        alg: res.getPublicKeyAlgorithm(),
        authenticatorData: toB64(res.getAuthenticatorData()),
        clientDataJSON: toB64(res.clientDataJSON),
      };
    });
  }

  function get(o) {
    return navigator.credentials.get({ publicKey: {
      challenge: toBuf(o.challenge),
      rpId: o.rpId,
      allowCredentials: creds(o.allowCredentials),
      userVerification: o.userVerification,
      timeout: o.timeout,
    } }).then(function (cred) {
      var res = cred && cred.response;
      if (!res) return null;
      var out = {
        id: toB64(cred.rawId),
        authenticatorData: toB64(res.authenticatorData),
        clientDataJSON: toB64(res.clientDataJSON),
        signature: toB64(res.signature),
      };
      if (res.userHandle && res.userHandle.byteLength) out.userHandle = toB64(res.userHandle);
      return out;
    });
  }

  go.addEventListener('click', function () {
    go.disabled = true;
    show('');
    post('/options').then(function (r) {
      if (r.status === 404) return finish('msg-dead');
      if (r.status === 429) return retry('msg-busy');
      var b = r.body;
      if (b.mode === 'unavailable') return finish('msg-unavailable');
      if (b.mode === 'full') return finish('msg-full');
      if (b.mode !== 'create' && b.mode !== 'get') return retry('msg-failed');
      return (b.mode === 'create' ? create(b.publicKey) : get(b.publicKey)).then(function (answer) {
        if (!answer) return finish('msg-nosupport');
        return post('/result', answer).then(function (res) {
          if (res.status === 404) return finish('msg-dead');
          if (res.status === 429) return retry('msg-busy');
          // S4.2: Face ID added from an "add" link: the one tip line for their app instead of the plain done line.
          // Rework 1: Face ID already on this account was used; a second tap adds the new one (its own sheet needs its own tap).
          if (res.body.ok === true && res.body.next === 'create') return retry('msg-step');
          // Final-review rework: this check cannot pass the action yet (a new Face ID): nothing changed, the page says when.
          if (res.body.ok === true && res.body.wait === 'added') return finish('msg-wait-added');
          if (res.body.ok === true && res.body.wait === 'young') return finish('msg-wait-young');
          if (res.body.ok === true && typeof res.body.reveal === 'string') return reveal(res.body.reveal);
          if (res.body.ok === true && res.body.download) return download(res.body.download);
          if (res.body.error === 'limit') return finish('msg-export-limit');
          if (res.body.ok === true) return finish(res.body.tip === 'imessage' ? 'msg-tip-imessage' : res.body.tip === 'whatsapp' ? 'msg-tip-whatsapp' : 'msg-done');
          if (res.body.error === 'server') return finish('msg-error');
          return retry('msg-failed');
        });
      });
    }).catch(function () {
      // Cancelled at the phone's sheet, or the network dropped: try again is safe (a new challenge is issued each time).
      retry('msg-failed');
    });
  });
})();
