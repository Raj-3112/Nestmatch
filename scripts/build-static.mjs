// Builds the static backup site (Netlify, Vercel) into dist/: public pages and assets only.
// Server code, tests, docs and server/demo-account.json are never copied.
// Without the server, matching, the map and NestBot work; sign-in, booking and admin show as offline.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'dist');
const FILES = ['index.html', 'app.html', 'admin.html', 'privacy.html', '404.html', 'robots.txt', 'sitemap.xml', 'manifest.webmanifest', '_headers'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of FILES) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f));
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true, filter: (src) => !src.endsWith('.DS_Store') });
console.log('Static site built in dist/');
