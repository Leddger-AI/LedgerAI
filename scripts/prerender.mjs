// A part of the build (vite.config.js). dist/index.html gets the front page as
// real HTML, so people see it before any script has loaded. Every other address
// gets the empty page the app draws into: app.html, or 404.html if public/_redirects
// does not know the address.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { FILE, fingerprint } from './publish-rule.mjs';

const EMPTY = '<div id="root"></div>';
const TEXT = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }; // sent compressed
const FONTS = /^(inter|outfit)-latin-wght-normal-.*\.woff2$/;

// Where the site lives, for search engines and link previews. Cloudflare names the address
// of this one version (https://1a2b3c.project.pages.dev); without its first part it is the site's.
const SITE = process.env.CF_PAGES_URL?.replace(/^https:\/\/[^.]+\.(?=[^.]+\.pages\.dev)/, 'https://').replace(/\/$/, '') || 'https://leddger-ai.netlify.app';

const EARLY = { '/dashboard': 'TodayPage', '/dashboard/sourcing': 'SourcingPage' };

/**
 * The files of the pages in EARLY are asked for together with the main code, not only
 * once that has run; on a slow phone that is a second later.
 */
function filesOf(bundle) {
  const files = (chunk, seen = new Set()) => {
    if (seen.has(chunk.fileName)) return seen;
    [chunk.fileName, ...chunk.viteMetadata?.importedCss || []].forEach((name) => seen.add(name));
    chunk.imports.forEach((name) => files(bundle[name], seen));
    return seen;
  };
  const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
  const start = files(chunks.find((chunk) => chunk.isEntry));
  const own = (page) => {
    const code = chunks.find((chunk) => chunk.facadeModuleId?.replaceAll('\\', '/').endsWith(`/src/${page}.jsx`));
    if (!code) throw new Error(`The code of ${page} was not found in the build.`);
    return [...files(code)].filter((name) => !start.has(name)).map((name) => `/${name}`);
  };
  const early = Object.entries(EARLY).map(([address, page]) => [address, own(`pages/${page}`)]);
  return { front: own('landing/LandingPage'), early: `<script>
      (${JSON.stringify(Object.fromEntries(early))}[location.pathname.replace(/\\/$/, '')] || []).forEach((href) => {
        const css = href.endsWith('.css');
        document.head.append(Object.assign(document.createElement('link'), { rel: css ? 'preload' : 'modulepreload', as: css ? 'style' : 'script', crossOrigin: '', href }));
      });
    </script>` };
}

/**
 * The headers of every page, in the format of the `_headers` file that Netlify and Cloudflare read. The policy
 * names everything a page may load, so a script that somebody smuggles in does not
 * run and cannot send anything away. Scripts written into a page are allowed by hash.
 */
function pageHeaders(pages, servers) {
  const inline = pages.flatMap((html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code));
  const hashes = [...new Set(inline)].map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  const policy = {
    'default-src': "'self'",
    'script-src': `'self' ${hashes.join(' ')}`,
    'style-src': "'self' 'unsafe-inline'", // emails and spreadsheets bring their own styles
    'img-src': "'self' data: blob: https:", // profile photos, and pictures in emails
    'font-src': "'self' data:",
    'connect-src': `'self' ${servers.map((url) => new URL(url).origin).join(' ')}`,
    'worker-src': "'self' blob:",
    'object-src': "'none'",
    'base-uri': "'self'",
    'form-action': "'self'",
    'frame-ancestors': "'none'",
  };
  return {
    'Content-Security-Policy': Object.entries(policy).map((part) => part.join(' ')).join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
}

export default function prerender() {
  let config;
  let own;
  const inDist = (...parts) => path.resolve(config.root, config.build.outDir, ...parts);
  return {
    name: 'prerender-front-page',
    configResolved(resolved) { config = resolved; },
    writeBundle(_options, bundle) { own = filesOf(bundle); },
    async closeBundle() {
      if (config.command !== 'build') return;
      const shell = readFileSync(inDist('index.html'), 'utf8');
      const fonts = readdirSync(inDist('assets')).filter((file) => FONTS.test(file)).map((file) => `/assets/${file}`);
      if (!shell.includes(EMPTY) || fonts.length !== 2) throw new Error('The front page could not be written: index.html or the fonts are not as expected.');
      const server = await createServer({
        root: config.root, configFile: false, mode: config.mode, appType: 'custom', logLevel: 'error', plugins: [react()],
        cacheDir: 'node_modules/.vite-prerender', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      });
      try {
        const { head, body } = await server.ssrLoadModule('/src/landing/prerender.jsx');
        const { default: intro } = await server.ssrLoadModule('/src/landing/intro.js');
        const html = await body();
        const page = shell.replace('</head>', () => `${head(SITE, fonts, own.front)}\n  </head>`).replace(EMPTY, () => `${intro}<div id="root">${html}</div>`);
        const app = shell.replace('</head>', () => `  ${own.early}\n  </head>`);
        writeFileSync(inDist('app.html'), app);
        writeFileSync(inDist('404.html'), app);
        writeFileSync(inDist('index.html'), page);
        const { API_BASE_URL } = await server.ssrLoadModule('/src/utils/server.js');
        const { supabaseUrl } = await server.ssrLoadModule('/src/supabaseClient.js');
        const headers = pageHeaders([app, page], [API_BASE_URL, supabaseUrl, 'https://api.github.com']);
        writeFileSync(inDist('_headers'), `/*\n${Object.entries(headers).map((line) => `  ${line.join(': ')}`).join('\n')}\n`);
        writeFileSync(inDist(FILE), JSON.stringify({ fingerprint: fingerprint() }));
      } finally { await server.close(); }
    },
    // The preview, which the browser tests use, answers as the hosts do with public/_redirects and `_headers`.
    configurePreviewServer(server) {
      const packed = {};
      const headers = readFileSync(inDist('_headers'), 'utf8').trim().split('\n').slice(1).map((line) => line.trim().split(/: (.*)/));
      const rules = readFileSync(inDist('_redirects'), 'utf8').split('\n').filter((line) => line.startsWith('/')).map((line) => line.split(/\s+/)[0]);
      const known = (pathname) => rules.some((rule) => (rule.endsWith('/*') ? pathname.startsWith(rule.slice(0, -1)) : pathname === rule));
      server.middlewares.use((req, res, next) => {
        for (const [name, value] of headers) res.setHeader(name, value);
        const { pathname } = new URL(req.url, 'http://preview');
        const missing = pathname !== '/' && !existsSync(inDist(`.${decodeURIComponent(pathname)}`));
        const status = missing && !known(pathname) ? 404 : 200;
        if (missing) req.url = '/app.html';
        const file = req.url === '/' ? '/index.html' : new URL(req.url, 'http://preview').pathname;
        const type = TEXT[path.extname(file)];
        if (!type || !req.headers['accept-encoding']?.includes('gzip')) return next();
        packed[file] ||= gzipSync(readFileSync(inDist(`.${file}`)));
        res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Content-Encoding': 'gzip', 'Cache-Control': 'no-cache' });
        return res.end(packed[file]);
      });
    },
  };
}
