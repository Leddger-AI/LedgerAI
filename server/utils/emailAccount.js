const { decrypt } = require('./crypto');
const { connectedTransport, isConnected } = require('./googleSender');
const { resolveSmtpHost } = require('./smtpHost');

// Some hosts, such as Render's free plan, block the ports that app passwords
// need. There emails go through Google's own API, for senders signed in with Google.
const APP_PASSWORD_REFUSED = 'This server cannot send with app passwords. Connect the address with Google instead.';
const canSend = (account) => account.authMethod === 'oauth2' || process.env.EMAIL_TRANSPORT !== 'gmail_api';

async function buildTransporterFromAccount(account) {
  if (isConnected(account)) return connectedTransport(account);
  if (account.authMethod === 'oauth2') {
    const { google } = require('googleapis');
    const OAuth2 = google.auth.OAuth2;
    const oauth2Client = new OAuth2(
      account.clientId,
      decrypt(account.clientSecret),
      'https://developers.google.com/oauthplayground'
    );
    oauth2Client.setCredentials({ refresh_token: decrypt(account.refreshToken) });
    if (process.env.EMAIL_TRANSPORT === 'gmail_api') {
      return require('./gmailApiTransport').createGmailApiTransport(oauth2Client);
    }
    const accessToken = await new Promise((resolve, reject) => {
      oauth2Client.getAccessToken((err, token) => {
        if (err) reject(err);
        resolve(token);
      });
    });
    return require('nodemailer').createTransport({
      service: 'gmail',
      auth: {
        type: 'OAuth2',
        user: account.email,
        accessToken,
        clientId: account.clientId,
        clientSecret: decrypt(account.clientSecret),
        refreshToken: decrypt(account.refreshToken),
      },
    });
  } else {
    if (!canSend(account)) throw new Error(APP_PASSWORD_REFUSED);
    const { address, servername } = await resolveSmtpHost(account.smtpHost, account.smtpPort);
    return require('nodemailer').createTransport({
      host: address,
      port: account.smtpPort,
      secure: account.smtpPort === 465,
      auth: {
        user: account.email,
        pass: decrypt(account.appPassword),
      },
      // The certificate is still checked against the name, not the address.
      ...(servername ? { tls: { servername } } : {}),
    });
  }
}

/** Why a test email did not go out, in words the person can act on. */
function explainSendError(error) {
  if (error.name === 'ReconnectNeeded' || /invalid_grant/.test(error.message)) return 'Google no longer accepts this connection. Connect the address again.';
  if (error.code === 'EAUTH' || [401, 403, 535].includes(error.responseCode)) return 'The mail server refused the sign-in. Check the address and its password or permission.';
  if (['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED', 'EDNS'].includes(error.code)) return 'The mail server could not be reached. Check its name and port.';
  return `The test email was not sent: ${error.message}`;
}

async function resolveEmailAccount(EmailAccount, ownerUid, accountId) {
  if (accountId) {
    return EmailAccount.findOne({ _id: accountId, ownerUid });
  }
  return await EmailAccount.findOne({ ownerUid, isDefault: true })
    || await EmailAccount.findOne({ ownerUid }).sort({ createdAt: 1 });
}

module.exports = { APP_PASSWORD_REFUSED, canSend, buildTransporterFromAccount, explainSendError, resolveEmailAccount };
