// Only for the build: the front page as HTML. scripts/prerender.mjs puts it into index.html.
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from '../App.jsx';
import { loadFront } from './front.js';
import ErrorScreen from '../components/ErrorScreen.jsx';

const SITE = 'https://leddger-ai.netlify.app';
const TITLE = 'LedgerAI: one ledger for your team’s time and hiring';
const TEXT = 'See what your meetings really take in person-hours, follow every candidate from first form to hired, and send the emails in between. Free, and the code is public.';

// The same parts as in main.jsx, or React would throw this page away and draw it again.
export async function body() {
  await loadFront();
  return renderToString(
    <StrictMode>
      <ErrorScreen>
        <StaticRouter location="/"><App /></StaticRouter>
      </ErrorScreen>
    </StrictMode>,
  );
}

/** What search engines and link previews read, and what the browser should fetch first. */
export const head = (fonts, files) => `
    <meta name="description" content="${TEXT}" />
    <link rel="canonical" href="${SITE}/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="LedgerAI" />
    <meta property="og:url" content="${SITE}/" />
    <meta property="og:title" content="${TITLE}" />
    <meta property="og:description" content="${TEXT}" />
    <meta property="og:image" content="${SITE}/landing/share.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="One ledger for your team’s time and hiring. Beside it a black notebook and slips of paper." />
    <meta name="twitter:card" content="summary_large_image" />
    ${fonts.map((file) => `<link rel="preload" as="font" type="font/woff2" href="${file}" crossorigin />`).join('\n    ')}
    ${files.map((file) => (file.endsWith('.css') ? `<link rel="stylesheet" crossorigin href="${file}" />` : `<link rel="modulepreload" crossorigin href="${file}" />`)).join('\n    ')}
    <script>
      // Somebody who is signed in, or comes back from Google or GitHub, goes on to the
      // dashboard. App.jsx shows this page after all when the session has ended.
      try {
        if (/access_token|code=|error/.test(location.hash + location.search) || Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key))) {
          document.documentElement.dataset.opening = '';
          setTimeout(() => { delete document.documentElement.dataset.opening; }, 4000);
        }
      } catch { /* storage is blocked, so nobody is signed in */ }
    </script>`;
