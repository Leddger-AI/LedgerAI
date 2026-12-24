/**
 * The real API with the real Supabase client and MongoDB. Only Supabase itself
 * and Google are stand-ins. Call useRealApi() once at the top of a test file.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const { startFakeGoogle, setGoogle } = require('../../e2e/fakeGoogle.cjs');

const EMAIL = 'owner@e2e.test'; // accounts the Supabase stand-in knows
const USER_ID = '11111111-1111-4111-8111-111111111111';
const signedIn = email => ({ Authorization: `Bearer x.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.x` });
const me = signedIn(EMAIL);
const someoneElse = signedIn('other@e2e.test');

let app, mongo, supabaseProcess, googleServer, supabaseUrl;

// In its own process: it is an ES module, which Jest cannot load here.
async function startSupabase() {
  const file = path.join(__dirname, '../../e2e/fakeSupabase.mjs');
  supabaseProcess = spawn(process.execPath, ['--input-type=module', '-e',
    `import { startFakeSupabase } from ${JSON.stringify(file)}; console.log((await startFakeSupabase(0)).address().port);`]);
  const port = await new Promise((resolve, reject) => {
    supabaseProcess.stdout.once('data', data => resolve(String(data).trim()));
    supabaseProcess.stderr.once('data', data => reject(new Error(String(data))));
  });
  supabaseUrl = `http://127.0.0.1:${port}`;
}

function useRealApi() {
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await startSupabase();
    googleServer = await startFakeGoogle(0);
    Object.assign(process.env, {
      SUPABASE_URL: supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: 'service', TEST_GOOGLE_URL: `http://127.0.0.1:${googleServer.address().port}`,
      GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret', FRONTEND_URL: 'https://app.example.invalid',
    });
    await mongoose.connect(mongo.getUri());
    app = require('../index.js');
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
    supabaseProcess.kill();
    googleServer.close();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map(collection => collection.deleteMany({})));
    for (const table of ['meetings', 'alerts', 'otp_challenges', 'candidates', 'form_submissions']) await fetch(`${supabaseUrl}/rest/v1/${table}?user_id=eq.${USER_ID}`, { method: 'DELETE' });
    setGoogle({ reset: true });
  });
}

const send = (method, url, body, as = me) => request(app)[method](`/api${url}`).set(as).send(body);
const ok = async (...args) => {
  const res = await send(...args);
  if (res.status >= 300) throw new Error(`${args[0]} ${args[1]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
/** Puts a row straight into the Supabase stand-in. */
const insert = async (table, row) => {
  const res = await fetch(`${supabaseUrl}/rest/v1/${table}`, {
    method: 'POST', headers: { 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify({ user_id: USER_ID, ...row }),
  });
  return (await res.json())[0];
};

module.exports = { EMAIL, USER_ID, someoneElse, useRealApi, getApp: () => app, send, ok, insert };
