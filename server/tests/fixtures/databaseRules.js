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

const OTHER = '22222222-2222-4222-8222-222222222222';

// What the meeting cost tables promise, on a new or an upgraded database.
async function expectMeetingCostRules() {
  await db.exec(`DELETE FROM projects; DELETE FROM team_members; DELETE FROM meetings; DELETE FROM alerts;
    INSERT INTO projects(user_id, name) VALUES ('${OTHER}', 'Theirs');
    INSERT INTO team_members(user_id, name, email, hourly_rate) VALUES ('${OTHER}', 'Ada', 'ada@example.invalid', 99);`);
  assert.deepEqual((await asUser('SELECT name FROM projects')).rows, [], 'read another user\'s project');
  assert.deepEqual((await asUser('SELECT hourly_rate FROM team_members')).rows, [], 'read another user\'s rates');
  assert.ok((await asUser(`INSERT INTO team_members(user_id, name) VALUES ('${OTHER}', 'Planted')`)).error, 'wrote into another account');

  await db.exec(`INSERT INTO projects(user_id, name) VALUES ('${USER}', 'Alpha')`);
  await assert.rejects(db.exec(`INSERT INTO projects(user_id, name) VALUES ('${USER}', 'ALPHA')`), { code: '23505' });
  // The two statements the server relies on: one row per event, one per alert.
  const event = title => `INSERT INTO meetings(user_id, title, calendar_event_id, cost) VALUES ('${USER}', '${title}', 'event-1', 10.25)
    ON CONFLICT (user_id, calendar_event_id) DO UPDATE SET title = excluded.title`;
  await db.exec(event('First'));
  await db.exec(event('Second'));
  await db.exec(`INSERT INTO meetings(user_id, title) VALUES ('${USER}', 'By hand'), ('${USER}', 'Another')`); // no event: never a clash
  const { rows } = await db.query('SELECT title, cost::float AS cost, source, excluded FROM meetings WHERE calendar_event_id IS NOT NULL');
  assert.deepEqual(rows, [{ title: 'Second', cost: 10.25, source: 'manual', excluded: false }]);
  const alert = `INSERT INTO alerts(user_id, type, title, dedupe_key) VALUES ('${USER}', 'info', 'A', 'k') ON CONFLICT (user_id, dedupe_key) DO NOTHING`;
  await db.exec(alert);
  await db.exec(alert);
  assert.equal((await db.query('SELECT 1 FROM alerts')).rows.length, 1);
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
  'migration fixes a database created with the old rule': async () => {
    await db.exec(`GRANT ALL ON otp_challenges TO anon, authenticated;
      DROP POLICY IF EXISTS "Users manage own otp challenges" ON otp_challenges;
      CREATE POLICY "Users manage own otp challenges" ON otp_challenges FOR ALL USING (auth.uid() = user_id);`);
    await db.exec(sql('otp_challenges_lockdown_migration.sql'));
    await db.exec(sql('otp_challenges_lockdown_migration.sql')); // safe to re-run
    await seedLockedCode();
    await expectLockIntact();
  },
  'fresh schema keeps meeting cost data apart and unique': expectMeetingCostRules,
  'meeting cost migration upgrades a database that has meetings': async () => {
    // Back to the tables as they were before this feature.
    await db.exec(`DROP TABLE projects; DROP TABLE team_members;
      ALTER TABLE meetings DROP COLUMN cost, DROP COLUMN rate_details, DROP COLUMN source, DROP COLUMN calendar_event_id, DROP COLUMN tagged_by, DROP COLUMN excluded;
      ALTER TABLE alerts DROP COLUMN dedupe_key, DROP COLUMN resolved_at;
      DELETE FROM meetings;
      INSERT INTO meetings(user_id, title, ai_project) VALUES ('${USER}', 'a', 'Phoenix'), ('${USER}', 'b', ' phoenix'), ('${USER}', 'c', NULL), ('${OTHER}', 'd', 'Phoenix');`);
    await db.exec(sql('meeting_cost_migration.sql'));
    await db.exec(sql('meeting_cost_migration.sql')); // safe to re-run
    const projects = (await db.query('SELECT user_id, name FROM projects ORDER BY user_id')).rows;
    assert.equal(projects.length, 2, 'each user gets one project from the names already used');
    const { rows } = await db.query(`SELECT DISTINCT ai_project FROM meetings WHERE user_id = '${USER}' AND ai_project IS NOT NULL`);
    assert.deepEqual(rows, [{ ai_project: projects[0].name }]);
    await expectMeetingCostRules();
  },
};

async function main() {
  db = new PGlite();
  await db.exec(SUPABASE_BASE);
  await db.exec(sql('supabase_schema.sql'));
  await db.exec(`INSERT INTO auth.users(id, email) VALUES ('${USER}', 'a@example.invalid'), ('${OTHER}', 'b@example.invalid')`);
  const results = {};
  for (const [name, check] of Object.entries(checks)) {
    try { await check(); results[name] = 'ok'; } catch (error) { results[name] = error.message; }
  }
  await db.close();
  process.stdout.write(`RESULTS ${JSON.stringify(results)}\n`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
