require('dotenv').config();
const { sendEmail, smtpEnabled } = require('../src/mailer');

async function main() {
  console.log('smtp enabled:', smtpEnabled());
  if (!smtpEnabled()) {
    console.error('SMTP not configured');
    process.exit(1);
  }

  const to = process.env.SMTP_USER;
  const result = await sendEmail({
    to,
    subject: 'MailBatch SMTP test',
    text: 'Hi, this is a real SMTP test from MailBatch.',
  });
  console.log('sent ok', result);
}

main().catch((err) => {
  console.error('send failed:', err.code || '', err.message);
  process.exit(1);
});
