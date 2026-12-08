/*
 * KITWRAP browser auth + API client.
 *
 * Root cause of the old "Cannot read properties of null (reading 'auth')":
 * the supabase-js UMD bundle publishes its namespace as a page-global
 * `var supabase`. App code that also used the identifier `supabase` for its
 * own (initially null) client overwrote that global, so the next
 * `supabase.auth...` call dereferenced null. Patching call sites with
 * `if (client)` guards only hid the symptom.
 *
 * Fix: this module captures the library namespace once, under a private
 * name, and exposes a single `KitAuth.ready()` promise that resolves to a
 * fully-constructed client or rejects with a descriptive AuthSetupError.
 * There is no code path that hands a null client to a caller.
 */
(function () {
  'use strict';

  var lib = window.supabase; // captured before any app code can shadow it

  function AuthSetupError(message) { this.name = 'AuthSetupError'; this.message = message; }
  AuthSetupError.prototype = Object.create(Error.prototype);

  function ApiError(message, status, code, fields) {
    this.name = 'ApiError'; this.message = message; this.status = status; this.code = code; this.fields = fields || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  var readyPromise = null;

  function ready() {
    if (readyPromise) return readyPromise;
    readyPromise = (async function () {
      if (!lib || typeof lib.createClient !== 'function') {
        throw new AuthSetupError('The sign-in library did not load. Please reload the page.');
      }
      var res;
      try { res = await fetch('/api/config', { cache: 'no-store', headers: { Accept: 'application/json' } }); }
      catch (e) { throw new AuthSetupError('Cannot reach the KITWRAP server. Check your connection and reload.'); }
      var cfg = await res.json().catch(function () { return null; });
      if (!res.ok || !cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
        throw new AuthSetupError((cfg && cfg.error) || ('Sign-in configuration failed (HTTP ' + res.status + ').'));
      }
      return lib.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
    })();
    // Allow a retry after a failure (e.g. offline) instead of caching the rejection forever.
    readyPromise.catch(function () { readyPromise = null; });
    return readyPromise;
  }

  async function session() {
    var client = await ready();
    var r = await client.auth.getSession();
    if (r.error) throw r.error;
    return r.data.session;
  }

  function emitExpired() {
    window.dispatchEvent(new CustomEvent('kitwrap:session-expired'));
  }

  /** Authenticated JSON request. Refreshes once on 401, then reports expiry. */
  async function api(path, options) {
    options = options || {};
    var client = await ready();
    var attempt = 0;
    while (true) {
      var s = await session();
      if (!s) { emitExpired(); throw new ApiError('Please sign in to continue.', 401, 'AUTH_REQUIRED'); }
      var res;
      try {
        res = await fetch(path, {
          method: options.method || 'GET',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + s.access_token },
          body: options.body ? JSON.stringify(options.body) : undefined,
        });
      } catch (e) {
        throw new ApiError('Network error — check your connection and try again.', 0, 'NETWORK');
      }
      var json = await res.json().catch(function () { return {}; });
      if (res.status === 401 && attempt === 0) {
        attempt++;
        var refreshed = await client.auth.refreshSession();
        if (!refreshed.error && refreshed.data.session) continue;
        await client.auth.signOut({ scope: 'local' }).catch(function () {});
        emitExpired();
      }
      if (!res.ok) throw new ApiError(json.error || ('Request failed (HTTP ' + res.status + ').'), res.status, json.code, json.fields);
      return json;
    }
  }

  window.KitAuth = { ready: ready, session: session, api: api, AuthSetupError: AuthSetupError, ApiError: ApiError };
})();
