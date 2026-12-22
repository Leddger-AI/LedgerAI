// Starts what the browser tests need: temporary MongoDB, stand-in Supabase, real API.
const path = require('node:path');
const { spawn } = require('node:child_process');
const { startFakeSupabase } = require('./fakeSupabase.cjs');
const { SUPABASE_PORT, API_PORT, WEB_PORT } = require('./ports.cjs');

const serverDir = path.join(__dirname, '../server');
const { MongoMemoryServer } = require(require.resolve('mongodb-memory-server', { paths: [serverDir] }));

async function main() {
  const mongo = await MongoMemoryServer.create();
  await startFakeSupabase(SUPABASE_PORT);
  // Every outside service is blanked so a local .env can never reach a real one.
  const api = spawn(process.execPath, ['index.js'], {
    cwd: serverDir,
    stdio: 'inherit',
    env: {
      ...process.env, NODE_ENV: 'test', PORT: String(API_PORT), MONGODB_URI: mongo.getUri(),
      SUPABASE_URL: `http://127.0.0.1:${SUPABASE_PORT}`, SUPABASE_SERVICE_ROLE_KEY: 'e2e-service-role',
      CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`, FRONTEND_URL: `http://127.0.0.1:${WEB_PORT}`,
      ENCRYPTION_KEY: '00'.repeat(32), REDIS_URL: '',
      CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '',
      GOOGLE_EMAIL: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', GOOGLE_REFRESH_TOKEN: '',
    },
  });
  const stop = async code => {
    api.kill('SIGTERM');
    await mongo.stop();
    process.exit(code);
  };
  process.once('SIGINT', () => stop(0));
  process.once('SIGTERM', () => stop(0));
  api.once('exit', code => stop(code || 1));
}

main().catch(error => { console.error(error); process.exit(1); });
