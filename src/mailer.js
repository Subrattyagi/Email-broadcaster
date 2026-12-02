const nodemailer = require('nodemailer');
const dns = require('dns').promises;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function smtpEnabled() {
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && pass);
}

let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_PORT) === '465',
      auth: {
        user: process.env.SMTP_USER,
        pass: (process.env.SMTP_PASS || '').replace(/\s+/g, ''),
      },
    });
  }
  return transporter;
}

// Need real MX records. A-only domains are not enough for mail.
async function assertDomainCanReceive(email) {
  const parts = String(email).split('@');
  if (parts.length !== 2 || !parts[1]) {
    const err = new Error('Invalid email address');
    err.code = 'PERMANENT';
    throw err;
  }

  const domain = parts[1].toLowerCase();

  try {
    const mx = await dns.resolveMx(domain);
    if (mx && mx.length) return;
  } catch (e) {
    // no mx
  }

  const err = new Error('No mail server (MX) found for domain ' + domain);
  err.code = 'PERMANENT';
  throw err;
}

async function sendEmailFake({ to, subject }) {
  const wait = 100 + Math.floor(Math.random() * 301);
  await sleep(wait);

  const email = String(to).toLowerCase();

  if (email.endsWith('@bounce.test')) {
    const err = new Error('Permanent bounce');
    err.code = 'PERMANENT';
    throw err;
  }

  if (Math.random() < 0.2) {
    const err = new Error('Temporary failure from mailer');
    err.code = 'TEMPORARY';
    throw err;
  }

  return {
    messageId: 'msg_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
  };
}

async function sendEmailSmtp({ to, subject, text }) {
  const email = String(to).toLowerCase();

  if (email.endsWith('@bounce.test')) {
    const err = new Error('Permanent bounce');
    err.code = 'PERMANENT';
    throw err;
  }

  // fail early for domains like kali.com that don't exist
  await assertDomainCanReceive(email);

  try {
    const info = await getTransporter().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: subject || '(no subject)',
      text: text || subject || 'Hello from MailBatch',
    });

    return {
      messageId: info.messageId || 'smtp_' + Date.now(),
    };
  } catch (e) {
    const msg = e.message || 'SMTP send failed';
    const err = new Error(msg);

    const permanentCodes = new Set(['EENVELOPE', 'EAUTH']);
    if (
      permanentCodes.has(e.code) ||
      /invalid login|authentication|recipient address rejected|domain .* couldn.?t be found/i.test(
        msg
      )
    ) {
      err.code = 'PERMANENT';
    } else {
      err.code = 'TEMPORARY';
    }
    throw err;
  }
}

async function sendEmail(payload) {
  if (smtpEnabled()) {
    return sendEmailSmtp(payload);
  }
  return sendEmailFake(payload);
}

module.exports = {
  sendEmail,
  smtpEnabled,
};
