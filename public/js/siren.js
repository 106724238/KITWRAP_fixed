/*
 * KITWRAP siren: a loud, recognisable emergency wail generated with the
 * Web Audio API (no audio files to download, works offline).
 *
 *   KitSiren.start(seconds)  start (or extend) the siren; auto-stops after `seconds`
 *   KitSiren.stop()          stop immediately
 *   KitSiren.playing         true while sounding
 *
 * Browsers only allow sound after a user gesture, so the audio engine is
 * "unlocked" on the first tap/click/key press anywhere on the page. A tap on
 * the SOS button itself also counts. An SOS that arrives from the wearable over
 * Bluetooth can only sound if the page was tapped at least once before.
 */
(function () {
  'use strict';
  var Ctx = window.AudioContext || window.webkitAudioContext;
  var ctx = null, nodes = null, stopTimer = null, buzzTimer = null;
  var listeners = [];

  function engine() {
    if (!Ctx) return null;
    if (!ctx) {
      // On iPhone/iPad (Safari 17+) "playback" lets the siren sound even when
      // the ring/silent switch is set to silent.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
      try { ctx = new Ctx(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }

  function unlock() {
    var c = engine();
    if (!c) return;
    // A one-sample silent buffer completes the unlock on iOS.
    try {
      var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (e) { /* ignore */ }
    ['pointerdown', 'touchend', 'keydown'].forEach(function (t) { document.removeEventListener(t, unlock, true); });
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (t) { document.addEventListener(t, unlock, true); });

  function notify() { listeners.forEach(function (fn) { try { fn(api.playing); } catch (e) { /* ignore */ } }); }

  function build(c) {
    var now = c.currentTime;
    // Master chain: oscillators -> filter -> compressor (loudness) -> master gain.
    var master = c.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(1.0, now + 0.08);
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 4; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.1;
    var tone = c.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 5000;
    tone.connect(comp); comp.connect(master); master.connect(c.destination);

    // Wail: the pitch sweeps between ~600 Hz and ~1500 Hz like an emergency siren.
    var lfo = c.createOscillator(), depth = c.createGain();
    lfo.type = 'triangle'; lfo.frequency.value = 0.9; depth.gain.value = 450;
    lfo.connect(depth);

    var oscs = [['sawtooth', 0], ['square', 7]].map(function (spec) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = spec[0]; o.frequency.value = 1050; o.detune.value = spec[1];
      depth.connect(o.frequency);
      g.gain.value = 0.5;
      o.connect(g); g.connect(tone);
      o.start(now);
      return o;
    });
    lfo.start(now);
    return { master: master, oscs: oscs, lfo: lfo };
  }

  function stop() {
    clearTimeout(stopTimer); clearInterval(buzzTimer);
    if (navigator.vibrate) navigator.vibrate(0);
    if (nodes && ctx) {
      var n = nodes, t = ctx.currentTime;
      nodes = null;
      try {
        n.master.gain.cancelScheduledValues(t);
        n.master.gain.setValueAtTime(n.master.gain.value, t);
        n.master.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        n.oscs.concat([n.lfo]).forEach(function (o) { o.stop(t + 0.15); });
      } catch (e) { /* already stopped */ }
    }
    api.playing = false; notify();
  }

  function start(seconds) {
    var c = engine();
    var ms = Math.max(1, seconds || 15) * 1000;
    if (!c) { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); return false; }
    if (!nodes) nodes = build(c);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(stop, ms);
    clearInterval(buzzTimer);
    if (navigator.vibrate) { navigator.vibrate([500, 200]); buzzTimer = setInterval(function () { navigator.vibrate([500, 200]); }, 700); }
    api.playing = true; notify();
    return true;
  }

  var api = {
    playing: false,
    start: start,
    stop: stop,
    onChange: function (fn) { listeners.push(fn); },
  };
  // Floating "Stop siren" button, shown only while the siren sounds.
  function mountStopButton() {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'siren-stop';
    btn.hidden = true;
    btn.innerHTML = '<span class="siren-dot" aria-hidden="true"></span>Stop siren';
    btn.addEventListener('click', stop);
    document.body.appendChild(btn);
    api.onChange(function (on) { btn.hidden = !on; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && api.playing) stop(); });
  }
  if (document.body) mountStopButton(); else document.addEventListener('DOMContentLoaded', mountStopButton);

  window.KitSiren = api;
})();
