const { BlockList, isIP } = require('node:net');
const { lookup } = require('node:dns/promises');

// Users choose their own SMTP host. Without these checks the server could be
// pointed at itself, its private network, or a cloud metadata service.
const MAIL_PORTS = new Set([25, 465, 587, 2525]);

// Kept apart: a shared list would match every IPv4 address against ::ffff:0:0/96.
const internal4 = new BlockList();
const internal6 = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
]) internal4.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
  ['::', 96], // unspecified, loopback, IPv4-compatible
  ['::ffff:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], // IPv4 embedded in IPv6
  ['2001::', 32], ['2002::', 16], // Teredo, 6to4
  ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) internal6.addSubnet(net, prefix, 'ipv6');

const refuse = message => Object.assign(new Error(message), { status: 400 });

// Local tests run a fake mail server on this machine. Never honoured in production.
function privateHostsAllowed() {
  return process.env.ALLOW_PRIVATE_SMTP === 'true' && process.env.NODE_ENV !== 'production';
}

function isInternal(address) {
  const family = isIP(address);
  if (family === 4) return internal4.check(address, 'ipv4');
  return family !== 6 || internal6.check(address, 'ipv6');
}

// Checks that need no network. Used when an account is saved.
function validateSmtpSettings(host, port) {
  if (privateHostsAllowed()) return;
  if (!MAIL_PORTS.has(Number(port))) throw refuse('SMTP port must be 25, 465, 587 or 2525');
  const name = String(host).trim().replace(/^\[|\]$/g, '');
  const validName = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(name);
  if (isIP(name) ? isInternal(name) : !validName) throw refuse('That mail server address is not allowed');
}

/**
 * Resolves the host and returns the address to connect to. The caller must
 * connect to that address, not the name, or DNS could change its answer
 * between this check and the connection.
 */
async function resolveSmtpHost(host, port) {
  validateSmtpSettings(host, port);
  const name = String(host).trim().replace(/^\[|\]$/g, '');
  if (isIP(name)) return { address: name };
  if (privateHostsAllowed()) return { address: name };
  let addresses;
  try {
    addresses = await lookup(name, { all: true });
  } catch {
    throw refuse(`Could not find the mail server ${name}`);
  }
  if (!addresses.length || addresses.some(entry => isInternal(entry.address))) {
    throw refuse('That mail server address is not allowed');
  }
  const preferred = addresses.find(entry => entry.family === 4) || addresses[0];
  return { address: preferred.address, servername: name };
}

module.exports = { validateSmtpSettings, resolveSmtpHost };
