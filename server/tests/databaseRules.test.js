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
  'fresh schema keeps one meeting per calendar event',
  'running the schema again upgrades an older database',
])('%s', name => {
  expect(results[name]).toBe('ok');
});
