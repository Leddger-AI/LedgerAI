// Starts everything the browser tests need: MongoDB in memory, the Supabase,
// Google and mail stand-ins, the real API, and a production build of the frontend.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { startFakeSupabase } from './fakeSupabase.mjs';
import fakeGoogle from './fakeGoogle.cjs';
import startFakeMail from './fakeMail.mjs';
import { SUPABASE_PORT, API_PORT, WEB_PORT, GOOGLE_PORT, SMTP_PORT, MAIL_PORT } from './ports.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { MongoMemoryServer } = createRequire(path.join(root, 'server/package.json'))('mongodb-memory-server');

const supabaseUrl = `http://127.0.0.1:${SUPABASE_PORT}`;
const apiUrl = `http://127.0.0.1:${API_PORT}`;
const webUrl = `http://127.0.0.1:${WEB_PORT}`;
const children = [];
let mongo;

const run = (command, args, options) => {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  children.push(child);
  return child;
};
const shutdown = async (code = 0) => {
  children.forEach((c) => c.kill());
  await mongo?.stop();
  process.exit(code);
};
process.on('SIGTERM', () => shutdown());
process.on('SIGINT', () => shutdown());

mongo = await MongoMemoryServer.create();
await startFakeSupabase(SUPABASE_PORT);
await fakeGoogle.startFakeGoogle(GOOGLE_PORT);
await startFakeMail(SMTP_PORT, MAIL_PORT);

run(process.execPath, ['--import', new URL('./packed.mjs', import.meta.url).href, 'index.js'], {
  cwd: path.join(root, 'server'),
  env: {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(API_PORT),
    MONGODB_URI: mongo.getUri('e2e'),
    SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: 'e2e-service-role',
    ENCRYPTION_KEY: 'ab'.repeat(32),
    FRONTEND_URL: webUrl,
    CORS_ORIGINS: webUrl,
    PUBLIC_API_URL: apiUrl,
    ADMIN_EMAILS: 'pages@e2e.test',
    // Only used by the calendar connection; ignored in production.
    GOOGLE_CLIENT_ID: 'e2e-client', GOOGLE_CLIENT_SECRET: 'e2e-secret', TEST_GOOGLE_URL: `http://127.0.0.1:${GOOGLE_PORT}`,
    GOOGLE_CALENDAR_REDIRECT_URI: `${apiUrl}/api/google-calendar/callback`,
    // Emails go to the stand-in on this machine; ignored in production.
    ALLOW_PRIVATE_SMTP: 'true', AGENDA_PROCESS_EVERY: '1 second',
    // Blank on purpose: dotenv keeps values that are already set, so a
    // developer's server/.env can never leak real services into a test run.
    GOOGLE_EMAIL: '', GOOGLE_REFRESH_TOKEN: '',
    GEMINI_API_KEY: '', GITHUB_TOKEN: '',
    CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '',
  },
}).on('exit', (code) => shutdown(code ?? 1));

const vite = path.join(root, 'node_modules/vite/bin/vite.js');
const outDir = 'node_modules/.e2e-dist';
run(process.execPath, [vite, 'build', '--mode', 'e2e', '--outDir', outDir, '--logLevel', 'error'], {
  cwd: root,
  env: { ...process.env, VITE_API_URL: apiUrl, VITE_SUPABASE_URL: supabaseUrl, VITE_SUPABASE_ANON_KEY: 'e2e-anon' },
}).on('exit', (code) => {
  if (code !== 0) return shutdown(code ?? 1);
  run(process.execPath, [vite, 'preview', '--outDir', outDir, '--host', '127.0.0.1', '--port', String(WEB_PORT), '--strictPort'], { cwd: root });
});
