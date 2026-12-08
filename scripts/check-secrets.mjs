// Fails if tracked or staged files look like they contain credentials.
// Usage: npm run check:secrets   (also safe to run in CI)
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' }).split('\n').filter(Boolean)
  .filter((f) => !/\.(webp|png|jpe?g|ico|woff2?)$/i.test(f) && !f.startsWith('node_modules/') && f !== 'package-lock.json');
const rules = [
  ['Telegram bot token', /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}\b/],
  ['JWT (Supabase key)', /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{20,}/],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Assigned secret', /^(SUPABASE_SERVICE_ROLE_KEY|TELEGRAM_BOT_TOKEN)[ \t]*=[ \t]*[^\s#]+/m],
];
const hits = [];
for (const f of files) {
  if (/^\.env(\.|$)/.test(f.split('/').pop()) && !f.endsWith('.env.example')) hits.push(`${f}: .env file must not be committed`);
  let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
  for (const [name, re] of rules) if (re.test(text)) hits.push(`${f}: possible ${name}`);
}
if (hits.length) { console.error('Secret scan FAILED:\n  ' + hits.join('\n  ')); process.exit(1); }
console.log(`Secret scan passed (${files.length} files).`);
