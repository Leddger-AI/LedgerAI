/**
 * Run by databaseRules.test.js in a child process: PGlite loads itself with a
 * native import(), which Jest's sandbox does not support.
 *
 * Runs the real SQL schema in an in-process Postgres and acts as a signed-in
 * user, the way a browser with a session token can through Supabase.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const sql = name => fs.readFileSync(path.join(__dirname, '../..', name), 'utf8');
const USER = '11111111-1111-4111-8111-111111111111';

// The parts of Supabase the schema relies on.
const SUPABASE_BASE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, raw_user_meta_data JSONB);
  CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
`;

let db;

async function seedLockedCode() {
  await db.exec(`DELETE FROM otp_challenges;
    INSERT INTO otp_challenges(user_id, action, otp_hash, attempts, locked_until, expires_at)
    VALUES ('${USER}', 'delete_account', 'hash', 5, now() + interval '15 minutes', now() + interval '15 minutes')`);
}

async function asUser(statement) {
  await db.exec(`SET test.uid = '${USER}'; SET ROLE authenticated;`);
  try { return await db.query(statement); }
  catch (error) { return { error, rows: [] }; }
  finally { await db.exec('RESET ROLE; RESET test.uid;'); }
}

async function expectLockIntact() {
  await asUser('UPDATE otp_challenges SET attempts = 0, locked_until = NULL');
  await asUser('DELETE FROM otp_challenges');
  const { rows } = await db.query('SELECT attempts, locked_until FROM otp_challenges');
  assert.equal(rows.length, 1, 'user deleted their own challenge');
  assert.equal(rows[0].attempts, 5, 'user reset the attempt counter');
  assert.notEqual(rows[0].locked_until, null, 'user cleared the lockout');
  assert.deepEqual((await asUser('SELECT otp_hash FROM otp_challenges')).rows, [], 'user read the code hash');
}

// What calendar import relies on: one row per event, and any number without one.
async function expectOneRowPerEvent() {
  await db.exec('DELETE FROM meetings');
  const event = title => `INSERT INTO meetings(user_id, title, calendar_event_id) VALUES ('${USER}', '${title}', 'event-1')
    ON CONFLICT (user_id, calendar_event_id) DO UPDATE SET title = excluded.title`;
  await db.exec(event('First'));
  await db.exec(event('Second'));
  await db.exec(`INSERT INTO meetings(user_id, title) VALUES ('${USER}', 'By hand'), ('${USER}', 'Another')`);
  const { rows } = await db.query('SELECT title, source FROM meetings ORDER BY title');
  assert.deepEqual(rows.map(row => row.title), ['Another', 'By hand', 'Second']);
  assert.ok(rows.every(row => row.source === 'manual'));
}

const checks = {
  // Guards against a broken harness that would make every denial pass.
  'own profile still readable': async () => {
    assert.deepEqual((await asUser('SELECT id FROM profiles')).rows, [{ id: USER }]);
  },
  'fresh schema protects security codes': async () => {
    await seedLockedCode();
    await expectLockIntact();
  },
  'fresh schema keeps one meeting per calendar event': expectOneRowPerEvent,
  'running the schema again upgrades an older database': async () => {
    await db.exec(`GRANT ALL ON otp_challenges TO anon, authenticated;
      CREATE POLICY "Users manage own otp challenges" ON otp_challenges FOR ALL USING (auth.uid() = user_id);
      ALTER TABLE meetings DROP COLUMN source, DROP COLUMN calendar_event_id;`);
    await db.exec(sql('supabase_schema.sql'));
    await db.exec(sql('supabase_schema.sql')); // safe to re-run
    await seedLockedCode();
    await expectLockIntact();
    await expectOneRowPerEvent();
  },
};

async function main() {
  db = new PGlite();
  await db.exec(SUPABASE_BASE);
  await db.exec(sql('supabase_schema.sql'));
  await db.exec(`INSERT INTO auth.users(id, email) VALUES ('${USER}', 'a@example.invalid')`);
  const results = {};
  for (const [name, check] of Object.entries(checks)) {
    try { await check(); results[name] = 'ok'; } catch (error) { results[name] = error.message; }
  }
  await db.close();
  process.stdout.write(`RESULTS ${JSON.stringify(results)}\n`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
