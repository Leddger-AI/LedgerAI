// A part of the build (vite.config.js). dist/index.html gets the front page as
// real HTML, so people see it before any script has loaded. Every other address
// gets dist/app.html, the empty page the app draws into (public/_redirects).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const EMPTY = '<div id="root"></div>';
const TEXT = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }; // sent compressed
const FONTS = /^(inter|outfit)-latin-wght-normal-.*\.woff2$/;

export default function prerender() {
  let config;
  const inDist = (...parts) => path.resolve(config.root, config.build.outDir, ...parts);
  return {
    name: 'prerender-front-page',
    configResolved(resolved) { config = resolved; },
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
        const page = shell.replace('</head>', () => `${head(fonts)}\n  </head>`).replace(EMPTY, () => `<div id="root">${body()}</div>`);
        writeFileSync(inDist('app.html'), shell);
        writeFileSync(inDist('index.html'), page);
      } finally { await server.close(); }
    },
    // The preview, which the browser tests use, answers like public/_redirects does on Netlify.
    configurePreviewServer(server) {
      const packed = {};
      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url, 'http://preview');
        if (pathname !== '/' && !existsSync(inDist(`.${decodeURIComponent(pathname)}`))) req.url = '/app.html';
        const file = req.url === '/' ? '/index.html' : new URL(req.url, 'http://preview').pathname;
        const type = TEXT[path.extname(file)];
        if (!type || !req.headers['accept-encoding']?.includes('gzip')) return next();
        packed[file] ||= gzipSync(readFileSync(inDist(`.${file}`)));
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Content-Encoding': 'gzip', 'Cache-Control': 'no-cache' });
        return res.end(packed[file]);
      });
    },
  };
}
