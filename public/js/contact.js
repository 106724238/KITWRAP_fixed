/* Website contact form → POST /api/contact → Telegram. */
(function () {
  'use strict';
  var form = document.getElementById('contactForm');
  if (!form) return;
  var $ = function (id) { return document.getElementById(id); };
  var startedAt = Date.now();
  var sending = false;
  var lastSent = '';

  $('cMessage').addEventListener('input', function () { $('cCount').textContent = this.value.length + ' / 2000'; });

  function setErr(field, input, msg) {
    $(field).textContent = msg || '';
    $(input).setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  function status(kind, text) {
    var s = $('cStatus');
    s.className = 'notice ' + kind; s.textContent = text; s.hidden = !text;
  }
  function validate(d) {
    var ok = true;
    setErr('eName', 'cName'); setErr('eContact', 'cContact'); setErr('eMessage', 'cMessage');
    if (d.name.trim().length < 2) { setErr('eName', 'cName', 'Please enter your name.'); ok = false; }
    if (d.message.trim().length < 10) { setErr('eMessage', 'cMessage', 'Please write at least 10 characters.'); ok = false; }
    var c = d.contact.trim();
    if (c && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) && !/^\+?[0-9 ().-]{7,20}$/.test(c) && !/^@[A-Za-z0-9_]{4,32}$/.test(c)) {
      setErr('eContact', 'cContact', 'Use an email, phone number or @username.'); ok = false;
    }
    return ok;
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (sending) return;
    var d = {
      name: $('cName').value, contact: $('cContact').value, topic: $('cTopic').value,
      message: $('cMessage').value, website: $('cWebsite').value, elapsedMs: Date.now() - startedAt,
    };
    if (!validate(d)) { status('bad', 'Please correct the highlighted fields.'); return; }
    var fp = [d.name, d.contact, d.message].join('|').trim().toLowerCase();
    if (fp === lastSent) { status('info', 'This message was already sent — we have it.'); return; }

    sending = true;
    var btn = $('cSubmit');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>Sending…';
    status('', '');
    try {
      var res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      var j = await res.json().catch(function () { return {}; });
      if (res.ok && j.ok) {
        lastSent = fp;
        form.reset(); $('cCount').textContent = '0 / 2000';
        status('ok', 'Thank you! Your message was delivered' + (j.reference ? ' (reference ' + j.reference + ')' : '') + '. We will reply soon.');
      } else if (res.status === 422 && j.fields) {
        if (j.fields.name) setErr('eName', 'cName', j.fields.name);
        if (j.fields.contact) setErr('eContact', 'cContact', j.fields.contact);
        if (j.fields.message) setErr('eMessage', 'cMessage', j.fields.message);
        status('bad', j.error || 'Please correct the highlighted fields.');
      } else if (res.status === 409) {
        lastSent = fp;
        status('info', j.error || 'This message was already sent.');
      } else {
        status('bad', j.error || 'Something went wrong (HTTP ' + res.status + '). Please try again.');
      }
    } catch (err) {
      status('bad', 'Network error — check your connection and try again.');
    } finally {
      sending = false;
      btn.disabled = false;
      btn.textContent = 'Send message';
    }
  });
})();
