/**
 * Database access rules, checked against the real SQL files. See the fixture.
 */
const { execFileSync } = require('child_process');
const path = require('path');

let results;
beforeAll(() => {
  const output = execFileSync(process.execPath, [path.join(__dirname, 'fixtures', 'databaseRules.js')], {
    encoding: 'utf8', timeout: 60000,
  });
  results = JSON.parse(output.match(/^RESULTS (.*)$/m)[1]);
}, 65000);

test.each([
  'own profile still readable',
  'fresh schema protects security codes',
  'migration fixes a database created with the old rule',
  'fresh schema keeps meeting cost data apart and unique',
  'meeting cost migration upgrades a database that has meetings',
])('%s', name => {
  expect(results[name]).toBe('ok');
});
