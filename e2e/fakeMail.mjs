// Stands in for a mail server: takes emails over SMTP and shows them over HTTP.
// An address that starts with "first-fails" is refused once, "refused" always.
import { createServer } from 'node:http';
import net from 'node:net';

const received = [];
const refusedOnce = new Set();

function refuses(address) {
  if (address.startsWith('refused')) return true;
  if (!address.startsWith('first-fails') || refusedOnce.has(address)) return false;
  refusedOnce.add(address);
  return true;
}

const smtp = net.createServer((socket) => {
  let [rest, message, to] = ['', null, ''];
  const say = (line) => socket.write(`${line}\r\n`);
  say('220 mail.e2e.test ESMTP');
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    const lines = (rest + chunk.toString('utf8')).split('\r\n');
    rest = lines.pop();
    for (const line of lines) {
      const command = line.toUpperCase();
      if (message) {
        if (line === '.') { received.push({ to, raw: message.join('\r\n') }); message = null; say('250 accepted'); } else message.push(line.replace(/^\.\./, '.'));
      } else if (/^(EHLO|HELO)/.test(command)) socket.write('250-mail.e2e.test\r\n250 AUTH PLAIN\r\n');
      else if (command.startsWith('AUTH')) say('235 welcome');
      else if (command.startsWith('RCPT TO')) { to = line.match(/<(.*?)>/)[1]; say(refuses(to) ? '550 No such mailbox' : '250 ok'); }
      else if (command === 'DATA') { message = []; say('354 go on'); }
      else if (command === 'QUIT') { say('221 bye'); socket.end(); }
      else say('250 ok');
    }
  });
});

export default async function startFakeMail(smtpPort, httpPort) {
  await new Promise((done) => { smtp.listen(smtpPort, '127.0.0.1', done); });
  const http = createServer((req, res) => {
    const to = new URL(req.url, 'http://mail').searchParams.get('to');
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(received.filter((m) => m.to === to).map((m) => m.raw)));
  });
  await new Promise((done) => { http.listen(httpPort, '127.0.0.1', done); });
}
