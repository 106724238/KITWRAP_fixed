/* Shared page chrome: mobile navigation, current year, service worker. */
(function () {
  'use strict';
  var toggle = document.querySelector('.nav-toggle');
  if (toggle) {
    var close = function () { document.body.classList.remove('nav-open'); toggle.setAttribute('aria-expanded', 'false'); };
    toggle.addEventListener('click', function () {
      var open = document.body.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.querySelectorAll('.nav a').forEach(function (a) { a.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', function () { if (window.innerWidth > 860) close(); });
  }
  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }

  /** Describes Web Bluetooth support for the current browser, honestly. */
  window.KitPlatform = {
    bluetooth: function () {
      var ua = navigator.userAgent || '';
      var iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      var supported = 'bluetooth' in navigator && window.isSecureContext;
      if (supported) return { supported: true, iOS: iOS, reason: '' };
      if (iOS) return { supported: false, iOS: true, reason: 'Safari and every other browser on iPhone/iPad use Apple’s WebKit engine, which does not implement Web Bluetooth. Direct BLE to the wearable needs the planned native iOS companion app.' };
      if (!window.isSecureContext) return { supported: false, iOS: false, reason: 'Web Bluetooth needs a secure (HTTPS) connection.' };
      if (/Firefox\//.test(ua)) return { supported: false, iOS: false, reason: 'Firefox does not support Web Bluetooth. Use Chrome or Edge on Android, Windows, macOS or ChromeOS.' };
      if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return { supported: false, iOS: false, reason: 'Safari does not support Web Bluetooth. Use Chrome or Edge.' };
      return { supported: false, iOS: false, reason: 'This browser does not expose Web Bluetooth. Use Chrome or Edge on Android or desktop.' };
    },
  };
})();
