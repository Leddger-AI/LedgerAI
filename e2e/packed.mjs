// On the live site, Cloudflare in front of Render compresses the API's answers. Loaded into
// the test's API (stack.mjs), so the speed tests do not wait for ten times the data.
import { ServerResponse } from 'node:http';
import { gzipSync } from 'node:zlib';

const { end } = ServerResponse.prototype;
ServerResponse.prototype.end = function endPacked(body, encoding, ...rest) {
  const json = String(this.getHeader('Content-Type')).startsWith('application/json');
  if (this.headersSent || !json || !body || typeof body === 'function' || this.req.method === 'HEAD' || this.getHeader('Content-Encoding') || !this.req.headers['accept-encoding']?.includes('gzip')) return end.call(this, body, encoding, ...rest);
  const packed = gzipSync(typeof body === 'string' ? Buffer.from(body, typeof encoding === 'string' ? encoding : 'utf8') : body);
  this.setHeader('Content-Encoding', 'gzip');
  this.setHeader('Content-Length', packed.length);
  return end.call(this, packed);
};
