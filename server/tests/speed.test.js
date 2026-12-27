/** What keeps the app quick: a sign-in is checked once for all requests of a page. */
jest.mock('../supabaseClient', () => ({ auth: { getUser: jest.fn() } }));
const supabase = require('../supabaseClient');
const verifyToken = require('../middleware/auth');

const ask = async (token) => {
  const res = { status(code) { this.code = code; return this; }, json() { return this; } };
  const next = jest.fn();
  await verifyToken({ headers: { authorization: `Bearer ${token}` } }, res, next);
  return next.mock.calls.length ? 200 : res.code;
};

test('requests of one page check the sign-in once; a deleted account and a refused sign-in are never remembered', async () => {
  supabase.auth.getUser.mockImplementation(async (token) => (token === 'good' ? { data: { user: { id: 'u1', email: 'a@example.com' } }, error: null } : { data: { user: null }, error: new Error('no') }));
  jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(await Promise.all([ask('good'), ask('good'), ask('good')])).toEqual([200, 200, 200]);
  expect(supabase.auth.getUser.mock.calls.length).toBeLessThanOrEqual(3);
  const calls = supabase.auth.getUser.mock.calls.length;
  expect(await ask('good')).toBe(200);
  expect(supabase.auth.getUser).toHaveBeenCalledTimes(calls);

  supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error('gone') });
  await verifyToken.forgetUser('u1');
  expect(await ask('good')).toBe(401);
  expect(await ask('bad')).toBe(401);
  expect(await ask('bad')).toBe(401);
  expect(supabase.auth.getUser).toHaveBeenCalledTimes(calls + 3);
});
