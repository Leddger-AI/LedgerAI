/**
 * A user chooses the SMTP host, so it must never let them reach the
 * server's own network (metadata service, databases, localhost).
 */
const mockLookup = jest.fn();
jest.mock('node:dns/promises', () => ({ lookup: (...args) => mockLookup(...args) }));
const mockCreateTransport = jest.fn(() => ({ sendMail: jest.fn() }));
jest.mock('nodemailer', () => ({ createTransport: (...args) => mockCreateTransport(...args) }));

const { encrypt } = require('../utils/crypto');
const { buildTransporterFromAccount } = require('../utils/emailAccount');

const account = (smtpHost, smtpPort = 587) => ({
  authMethod: 'app_password', email: 'a@example.com', appPassword: encrypt('pw'), smtpHost, smtpPort,
});

beforeEach(() => { mockLookup.mockReset(); mockCreateTransport.mockClear(); });

test.each([
  '127.0.0.1', '10.0.0.5', '172.16.9.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0',
  '::1', '[::1]', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1',
])('refuses internal address %s', async host => {
  mockLookup.mockImplementation(async h => [{ address: h, family: h.includes(':') ? 6 : 4 }]);
  await expect(buildTransporterFromAccount(account(host))).rejects.toThrow(/mail server/i);
  expect(mockCreateTransport).not.toHaveBeenCalled();
});

test('refuses a public name when any of its addresses is internal', async () => {
  mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }, { address: '169.254.169.254', family: 4 }]);
  await expect(buildTransporterFromAccount(account('sneaky.example.com'))).rejects.toThrow(/mail server/i);
});

test('refuses ports that are not mail ports', async () => {
  mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
  await expect(buildTransporterFromAccount(account('smtp.example.com', 6379))).rejects.toThrow(/port/i);
});

test('connects to the address it checked and still verifies the certificate for the name', async () => {
  mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
  await buildTransporterFromAccount(account('smtp.example.com', 465));
  expect(mockCreateTransport).toHaveBeenCalledWith(expect.objectContaining({
    host: '93.184.216.34', port: 465, secure: true, tls: expect.objectContaining({ servername: 'smtp.example.com' }),
  }));
});
