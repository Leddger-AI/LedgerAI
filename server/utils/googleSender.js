// Sending from a person's own Gmail address after they agree on Google's page.
// The permission can only send: it cannot read any email.
const EmailAccount = require('../models/EmailAccount');
const { encrypt, decrypt } = require('./crypto');
const { google, permissionUrl, redirectUri, tokenRequest, emailFrom } = require('./googleCalendar');

const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const SCOPES = [SEND_SCOPE, 'https://www.googleapis.com/auth/userinfo.email'];

const senderUrl = (ownerUid) => permissionUrl(ownerUid, 'sender', SCOPES);

/** Whether the account was connected on Google's page, with this server's own client. */
const isConnected = (account) => account.authMethod === 'oauth2' && !account.clientId;

/** Saves the address the person agreed with, or null if sending was not allowed. */
async function connectSender(ownerUid, code) {
  const tokens = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() });
  const email = emailFrom(tokens.id_token);
  if (!email || !tokens.refresh_token || !String(tokens.scope || '').split(' ').includes(SEND_SCOPE)) return null;
  const isDefault = !await EmailAccount.exists({ ownerUid, isDefault: true, email: { $ne: email } });
  return EmailAccount.findOneAndUpdate({ ownerUid, email }, {
    $set: {
      authMethod: 'oauth2', refreshToken: encrypt(tokens.refresh_token),
      clientId: null, clientSecret: null, appPassword: null,
      isDefault, checkedAt: null, checkError: null, updatedAt: new Date(),
    },
  }, { upsert: true, new: true, setDefaultsOnInsert: true });
}

/** Sends through Google's own API, which also works where mail ports are blocked. */
function connectedTransport(account) {
  const mime = require('nodemailer').createTransport({ streamTransport: true, buffer: true });
  return {
    async sendMail(options) {
      const { message } = await mime.sendMail(options);
      const { access_token: token } = await tokenRequest({ grant_type: 'refresh_token', refresh_token: decrypt(account.refreshToken) });
      let response;
      try {
        response = await fetch(google('gmail.googleapis.com', '/gmail/v1/users/me/messages/send'), {
          method: 'POST', signal: AbortSignal.timeout(30_000),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ raw: message.toString('base64url') }),
        });
      } catch (error) {
        throw Object.assign(new Error(`Google did not answer: ${error.message}`), { code: 'EDELIVERYUNKNOWN' });
      }
      const body = await response.json().catch(() => ({}));
      if (response.ok) return { messageId: body.id, accepted: [options.to] };
      // After a server error Gmail may still have sent it, so nobody is asked to try again blindly.
      const unknown = response.status === 429 || response.status >= 500;
      throw Object.assign(new Error(body.error?.message || `Google answered ${response.status}`), { responseCode: response.status, ...(unknown && { code: 'EDELIVERYUNKNOWN' }) });
    },
  };
}

module.exports = { SEND_SCOPE, senderUrl, isConnected, connectSender, connectedTransport };
