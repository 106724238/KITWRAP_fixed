/* KITWRAP dashboard: auth, profile/contacts, BLE wearable, alert state machine. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  // ---------------- BLE protocol (must match firmware/kitwrap/kitwrap.ino) ----------------
  var SERVICE_UUID = '12345678-1234-5678-1234-56789abcdef0';
  var DATA_UUID = '12345678-1234-5678-1234-56789abcdef1';
  var CMD_UUID = '12345678-1234-5678-1234-56789abcdef2';

  var CFG = {
    HR_HIGH: 150, HR_LOW: 40, HR_WINDOWS: 2, IRR_WINDOWS: 3,
    COUNTDOWN_S: 30, COOLDOWN_S: 60, CANCEL_S: 20, MAX_CONTACTS: 5,
  };
  var REASONS = {
    SOS: 'SOS button pressed', FALL: 'Fall detected', HR_HIGH: 'Heart rate too high',
    HR_LOW: 'Heart rate too low', HR_IRREGULAR: 'Irregular heart rhythm',
    HR_REPORT: 'Heart-rate report', LOCATION: 'Location shared',
  };

  var client = null;
  var currentUser = null;

  // ---------------- UI helpers ----------------
  function log(msg) {
    var t = new Date().toLocaleTimeString([], { hour12: false });
    $('log').textContent = '[' + t + '] ' + msg + '\n' + $('log').textContent;
  }
  function notice(el, kind, text) {
    if (!text) { el.hidden = true; return; }
    el.className = 'notice ' + kind; el.textContent = text; el.hidden = false;
  }
  function busy(btn, on, label) {
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + (label || 'Working…'); }
    else { btn.disabled = false; btn.textContent = btn.dataset.label || btn.textContent; }
  }

  // ---------------- Auth ----------------
  var mode = 'signin';
  function setMode(m) {
    mode = m;
    document.querySelectorAll('#authTabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.mode === m)); });
    $('authSubmit').textContent = m === 'signin' ? 'Sign in' : 'Create account';
    $('authPassword').autocomplete = m === 'signin' ? 'current-password' : 'new-password';
    $('pwHint').hidden = m === 'signin';
    notice($('authNotice'));
  }
  document.querySelectorAll('#authTabs button').forEach(function (b) { b.onclick = function () { setMode(b.dataset.mode); }; });

  function showView(user) {
    currentUser = user;
    $('authView').hidden = !!user;
    $('dashView').hidden = !user;
    $('btnLogout').hidden = !user;
    if (user) {
      $('whoami').textContent = 'Signed in as ' + user.email;
      loadProfile();
      loadHistory();
    }
  }

  $('authForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var email = $('authEmail').value.trim();
    var password = $('authPassword').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return notice($('authNotice'), 'bad', 'Enter a valid email address.');
    if (password.length < (mode === 'signup' ? 8 : 1)) return notice($('authNotice'), 'bad', mode === 'signup' ? 'Password must be at least 8 characters.' : 'Enter your password.');
    var btn = $('authSubmit');
    busy(btn, true, mode === 'signin' ? 'Signing in…' : 'Creating account…');
    try {
      if (mode === 'signin') {
        var r = await client.auth.signInWithPassword({ email: email, password: password });
        if (r.error) throw r.error;
        log('Signed in.');
      } else {
        var s = await client.auth.signUp({ email: email, password: password, options: { emailRedirectTo: location.origin + '/app' } });
        if (s.error) throw s.error;
        if (s.data.session) notice($('authNotice'), 'ok', 'Account created. You are signed in.');
        else notice($('authNotice'), 'info', 'Check your inbox and confirm your email, then sign in.');
      }
    } catch (err) {
      var msg = err && err.message ? err.message : String(err);
      if (/Invalid login credentials/i.test(msg)) msg = 'Incorrect email or password.';
      if (/Email not confirmed/i.test(msg)) msg = 'Please confirm your email address first (check your inbox).';
      notice($('authNotice'), 'bad', msg);
    } finally { busy(btn, false); }
  });

  $('btnForgot').onclick = async function () {
    var email = $('authEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return notice($('authNotice'), 'warn', 'Enter your email above first, then press “Forgot password?”.');
    var r = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/app' });
    notice($('authNotice'), r.error ? 'bad' : 'info', r.error ? r.error.message : 'If an account exists for this email, a reset link is on its way.');
  };

  $('resetForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var pw = $('newPassword').value;
    if (pw.length < 8) return notice($('authNotice'), 'bad', 'Password must be at least 8 characters.');
    var r = await client.auth.updateUser({ password: pw });
    if (r.error) return notice($('authNotice'), 'bad', r.error.message);
    $('resetForm').hidden = true; $('authForm').hidden = false;
    notice($('authNotice'), 'ok', 'Password updated.');
  });

  $('btnLogout').onclick = async function () {
    await client.auth.signOut();
    log('Signed out.');
  };

  window.addEventListener('kitwrap:session-expired', function () {
    showView(null);
    notice($('authNotice'), 'warn', 'Your session has expired. Please sign in again.');
  });

  // ---------------- Profile & contacts ----------------
  function contactRow(c) {
    var row = document.createElement('div');
    row.className = 'contact-row';
    row.innerHTML =
      '<input class="input cname" maxlength="60" placeholder="Name" aria-label="Contact name">' +
      '<input class="input cid" inputmode="numeric" maxlength="21" placeholder="Telegram chat ID" aria-label="Telegram chat ID">' +
      '<button type="button" class="icon-btn" aria-label="Remove contact">✕</button>';
    row.querySelector('.cname').value = (c && c.name) || '';
    row.querySelector('.cid').value = (c && c.chatId) || '';
    row.querySelector('button').onclick = function () { row.remove(); syncCount(); };
    return row;
  }
  function syncCount() {
    var n = $('contacts').children.length;
    $('contactCount').textContent = n + ' / ' + CFG.MAX_CONTACTS;
    $('btnAdd').disabled = n >= CFG.MAX_CONTACTS;
  }
  function setContacts(list) {
    $('contacts').innerHTML = '';
    (list.length ? list : [{}]).forEach(function (c) { $('contacts').appendChild(contactRow(c)); });
    syncCount();
  }
  $('btnAdd').onclick = function () { if ($('contacts').children.length < CFG.MAX_CONTACTS) { $('contacts').appendChild(contactRow()); syncCount(); } };

  async function loadProfile() {
    try {
      var p = await KitAuth.api('/api/profile');
      $('uname').value = p.name || '';
      $('helloName').textContent = p.name ? ', ' + p.name : '';
      setContacts(p.contacts || []);
    } catch (e) { log('Could not load profile: ' + e.message); notice($('profileNotice'), 'bad', e.message); }
  }
  function collectContacts() {
    return Array.prototype.map.call($('contacts').children, function (row) {
      return { name: row.querySelector('.cname').value, chatId: row.querySelector('.cid').value.replace(/\s/g, '') };
    }).filter(function (c) { return c.name.trim() || c.chatId; });
  }
  async function saveProfile() {
    var r = await KitAuth.api('/api/profile', { method: 'PUT', body: { name: $('uname').value, contacts: collectContacts() } });
    $('helloName').textContent = $('uname').value.trim() ? ', ' + $('uname').value.trim() : '';
    log('Saved profile with ' + r.contacts + ' contact(s).');
    return r;
  }
  $('profileForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var btn = $('btnSave'); busy(btn, true, 'Saving…');
    try { var r = await saveProfile(); notice($('profileNotice'), 'ok', 'Saved ' + r.contacts + ' contact(s).'); }
    catch (err) { notice($('profileNotice'), 'bad', err.message); }
    finally { busy(btn, false); }
  });
  $('btnTest').onclick = async function () {
    var btn = $('btnTest'); busy(btn, true, 'Sending…');
    try {
      await saveProfile();
      var r = await KitAuth.api('/api/test', { method: 'POST' });
      var msg = r.demo ? 'Demo mode: TELEGRAM_BOT_TOKEN is not configured on the server, so nothing was sent.'
        : 'Test message delivered to ' + r.sent + ' contact(s)' + (r.failed ? ', ' + r.failed + ' failed (' + (r.errors || []).join('; ') + ')' : '') + '.';
      notice($('profileNotice'), r.demo ? 'warn' : (r.failed ? 'warn' : 'ok'), msg);
      log(msg);
    } catch (err) { notice($('profileNotice'), 'bad', err.message); log('Test failed: ' + err.message); }
    finally { busy(btn, false); }
  };

  // ---------------- Alert history ----------------
  async function loadHistory() {
    try {
      var list = await KitAuth.api('/api/alerts');
      var ul = $('history'); ul.innerHTML = '';
      if (!list.length) { ul.innerHTML = '<li class="muted">No alerts yet.</li>'; return; }
      list.forEach(function (a) {
        var li = document.createElement('li');
        var left = document.createElement('div');
        var t = document.createElement('div'); t.className = 't'; t.textContent = REASONS[a.type] || a.type;
        var m = document.createElement('div'); m.className = 'm';
        m.textContent = new Date(a.at).toLocaleString() + (a.bpm ? ' · ' + a.bpm + ' bpm' : '') + (a.loc ? ' · GPS' : '');
        left.appendChild(t); left.appendChild(m);
        var pill = document.createElement('span');
        pill.className = 'pill ' + (a.demo ? 'warn' : a.sent ? 'ok' : 'bad');
        pill.textContent = a.demo ? 'Demo' : a.sent + ' sent' + (a.failed ? ' · ' + a.failed + ' failed' : '');
        li.appendChild(left); li.appendChild(pill); ul.appendChild(li);
      });
    } catch (e) { log('Could not load alert history: ' + e.message); }
  }
  $('btnRefresh').onclick = loadHistory;
  $('btnClear').onclick = function () { $('log').textContent = ''; };

  // ---------------- Sound + vibration ----------------
  var audioCtx, alarmTimer;
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.connect(g); g.connect(audioCtx.destination);
      o.frequency.value = 880; g.gain.value = 0.2;
      o.start(); o.stop(audioCtx.currentTime + 0.22);
    } catch (e) { /* audio unavailable */ }
  }
  function alarm(on) {
    clearInterval(alarmTimer);
    if (on) { beep(); alarmTimer = setInterval(function () { beep(); if (navigator.vibrate) navigator.vibrate(200); }, 700); }
  }

  // ---------------- Alert state machine: IDLE → COUNTDOWN → SENT → IDLE ----------------
  var state = 'IDLE', countdownTimer = null, remaining = 0, pendingType = null, lastBpm = 0, lastFocus = null;
  var counters = { high: 0, low: 0, irr: 0 };

  function showOverlay(on) {
    $('overlay').classList.toggle('show', on);
    if (on) { lastFocus = document.activeElement; $('btnOk').focus(); }
    else if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function startCountdown(type) {
    if (state !== 'IDLE') return log('An alert is already in progress — ignored ' + type + '.');
    state = 'COUNTDOWN'; pendingType = type; remaining = CFG.COUNTDOWN_S;
    $('reason').textContent = REASONS[type]; $('count').textContent = remaining;
    showOverlay(true); alarm(true); sendCmd(1);
    log('Countdown started: ' + REASONS[type]);
    countdownTimer = setInterval(function () {
      remaining--; $('count').textContent = remaining;
      if (remaining <= 0) sendAlert(pendingType);
    }, 1000);
  }
  function cancelCountdown() {
    clearInterval(countdownTimer); alarm(false); sendCmd(0); showOverlay(false);
    state = 'IDLE'; log('Cancelled by user (“I’m okay”).');
  }
  function getPosition() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        function (p) { resolve({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        function () { resolve(null); },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 });
    });
  }
  async function sendAlert(type) {
    clearInterval(countdownTimer); alarm(false); sendCmd(0); showOverlay(false);
    state = 'SENT';
    log('Sending alert: ' + REASONS[type] + '…');
    var pos = await getPosition();
    try {
      var r = await KitAuth.api('/api/alert', { method: 'POST', body: { type: type, bpm: lastBpm || null, lat: pos ? pos.lat : null, lng: pos ? pos.lng : null, device: 'wristband' } });
      var summary = r.demo ? 'Demo mode — Telegram is not configured on the server.' : 'Alert delivered to ' + r.sent + ' contact(s)' + (r.failed ? ', ' + r.failed + ' failed' : '') + '.';
      log(summary + (pos ? '' : ' (no GPS fix)'));
      $('sentmsg').textContent = '“' + REASONS[type] + '” — ' + summary;
      $('sentbar').hidden = false;
      setTimeout(function () { $('sentbar').hidden = true; }, CFG.CANCEL_S * 1000);
      loadHistory();
    } catch (e) {
      log('Alert failed: ' + e.message);
      $('sentmsg').textContent = 'Alert could not be sent: ' + e.message;
      $('sentbar').hidden = false;
      if (navigator.vibrate) navigator.vibrate([500, 200, 500]);
    }
    setTimeout(function () { state = 'IDLE'; }, CFG.COOLDOWN_S * 1000);
  }
  function evaluateHR(bpm, irregular, active) {
    if (bpm === 0) return;
    counters.high = (bpm > CFG.HR_HIGH && !active) ? counters.high + 1 : 0;
    counters.low = (bpm < CFG.HR_LOW) ? counters.low + 1 : 0;
    counters.irr = (irregular && !active) ? counters.irr + 1 : 0;
    if (counters.high >= CFG.HR_WINDOWS) { counters.high = 0; startCountdown('HR_HIGH'); }
    else if (counters.low >= CFG.HR_WINDOWS) { counters.low = 0; startCountdown('HR_LOW'); }
    else if (counters.irr >= CFG.IRR_WINDOWS) { counters.irr = 0; startCountdown('HR_IRREGULAR'); }
  }
  function showBpm(bpm, source, info) {
    $('bpm').textContent = bpm || '--';
    $('bpmWrap').classList.toggle('beating', !!bpm);
    $('hrSource').textContent = source;
    $('hrinfo').textContent = info;
  }

  // ---------------- Web Bluetooth ----------------
  var btDevice = null, cmdChar = null, reconnectTimer = null;
  var bt = KitPlatform.bluetooth();
  if (!bt.supported) {
    $('btnConnect').disabled = true;
    $('btnConnect').textContent = 'Bluetooth unavailable in this browser';
    var c = $('compat'); c.hidden = false;
    c.innerHTML = '<div class="notice ' + (bt.iOS ? 'info' : 'warn') + '"></div>';
    var n = c.firstChild; n.textContent = bt.reason;
    if (bt.iOS) {
      var d = document.createElement('details');
      d.innerHTML = '<summary>What works on iPhone?</summary><p class="muted" style="margin:8px 0 0">Everything except the direct BLE link: sign-in, contacts, test messages, SOS and simulated alerts (sent from this page with your phone’s GPS), and the 3D Studio. The roadmap adds a native iOS companion app (Swift + Core Bluetooth) that talks to the same BLE service and calls the same KITWRAP API.</p>';
      c.appendChild(d);
    }
  }

  async function connectBLE() {
    try {
      btDevice = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE_UUID] }] });
      btDevice.addEventListener('gattserverdisconnected', onDisconnected);
      await openGatt();
    } catch (e) {
      if (e && e.name === 'NotFoundError') log('Bluetooth pairing cancelled.');
      else log('Bluetooth connection failed: ' + e.message);
    }
  }
  async function openGatt() {
    var server = await btDevice.gatt.connect();
    var service = await server.getPrimaryService(SERVICE_UUID);
    var dataChar = await service.getCharacteristic(DATA_UUID);
    cmdChar = await service.getCharacteristic(CMD_UUID);
    await dataChar.startNotifications();
    dataChar.addEventListener('characteristicvaluechanged', onData);
    $('conn').textContent = 'Connected · ' + (btDevice.name || 'KITWRAP');
    $('conn').className = 'pill ok';
    $('btnConnect').textContent = 'Disconnect';
    log('Wearable connected.');
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
  }
  function onDisconnected() {
    cmdChar = null;
    if (!btDevice) return;
    $('conn').textContent = 'Reconnecting…'; $('conn').className = 'pill warn';
    log('Wearable disconnected — retrying in 3 s.');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(function () { if (btDevice) openGatt().catch(onDisconnected); }, 3000);
  }
  function disconnectBLE() {
    var dev = btDevice; btDevice = null; clearTimeout(reconnectTimer);
    if (dev && dev.gatt.connected) dev.gatt.disconnect();
    $('conn').textContent = 'Not connected'; $('conn').className = 'pill';
    $('btnConnect').textContent = 'Connect via Bluetooth';
    log('Wearable disconnected by user.');
  }
  async function sendCmd(v) {
    if (!cmdChar) return;
    try { await cmdChar.writeValue(new Uint8Array([v])); } catch (e) { /* link may be down */ }
  }
  function onData(ev) {
    var dv = ev.target.value;
    if (dv.byteLength < 4) return;
    var bpm = dv.getUint8(0), event = dv.getUint8(1), irr = dv.getUint8(2), active = dv.getUint8(3);
    if (event === 1) { sos('Wearable SOS button'); return; }
    if (event === 2) { log('Wearable: fall detected.'); startCountdown('FALL'); return; }
    lastBpm = bpm;
    showBpm(bpm, 'Wearable', bpm
      ? 'Updated ' + new Date().toLocaleTimeString() + (irr ? ' · irregular rhythm' : '') + (active ? ' · active' : '')
      : 'Sensor not in contact with skin.');
    evaluateHR(bpm, irr, active);
  }
  $('btnConnect').onclick = function () { if (btDevice) disconnectBLE(); else connectBLE(); };

  // ---------------- Events ----------------
  $('btnOk').onclick = cancelCountdown;
  $('overlay').addEventListener('keydown', function (e) { if (e.key === 'Tab') { e.preventDefault(); $('btnOk').focus(); } });
  $('btnWrong').onclick = async function () {
    if (window.KitSiren) KitSiren.stop();
    $('sentbar').hidden = true;
    try {
      var r = await KitAuth.api('/api/cancel', { method: 'POST' });
      log(r.demo ? 'False alarm recorded (demo mode).' : 'False-alarm notice sent to ' + r.sent + ' contact(s).');
    } catch (e) { log('Could not send false-alarm notice: ' + e.message); }
  };
  // SOS: sound the siren straight away (the tap unlocks audio), then send.
  var SIREN_S = 20;
  function sos(source) {
    if (window.KitSiren) KitSiren.start(SIREN_S);
    log((source || 'SOS button') + ' - siren on.');
    sendAlert('SOS');
  }
  $('dSOS').onclick = function () { sos('SOS button'); };
  $('dFall').onclick = function () { startCountdown('FALL'); };
  $('dHR').onclick = function () { lastBpm = 160; showBpm(160, 'Simulated', 'Simulated reading at ' + new Date().toLocaleTimeString()); startCountdown('HR_HIGH'); };

  // ---------------- Boot ----------------
  (async function boot() {
    try {
      client = await KitAuth.ready();
    } catch (e) {
      notice($('authNotice'), 'bad', e.message);
      $('authSubmit').disabled = true;
      $('btnForgot').disabled = true;
      return;
    }
    $('authSubmit').disabled = false;
    client.auth.onAuthStateChange(function (event, session) {
      if (event === 'PASSWORD_RECOVERY') {
        showView(null);
        $('authForm').hidden = true; $('resetForm').hidden = false; $('authTabs').hidden = true;
        notice($('authNotice'), 'info', 'Choose a new password for your account.');
        return;
      }
      var user = session ? session.user : null;
      if ((user && user.id) !== (currentUser && currentUser.id)) setTimeout(function () { showView(user); }, 0);
    });
    var s = await KitAuth.session().catch(function () { return null; });
    showView(s ? s.user : null);
  })();
})();
