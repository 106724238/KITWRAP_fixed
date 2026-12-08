// Build step (run by Vercel and `npm run build`):
//  1. self-host the pinned supabase-js browser bundle (no CDN dependency)
//  2. bundle + minify the three.js product viewer
import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = (p) => path.join(root, 'public', p);

await mkdir(out('vendor'), { recursive: true });
await copyFile(path.join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), out('vendor/supabase.js'));

await build({
  entryPoints: [path.join(root, 'src/viewer/main.js')],
  outfile: out('assets/viewer.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info',
});
console.log('KITWRAP build complete.');
