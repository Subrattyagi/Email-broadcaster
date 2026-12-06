const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { Worker } = require('bullmq');
const { sequelize, Recipient } = require('./models');
const { sendEmail, smtpEnabled } = require('./mailer');
const { connection, QUEUE_NAME } = require('./queue');

async function processJob(job) {
  const { recipientId } = job.data;
  const recipient = await Recipient.findByPk(recipientId);

  if (!recipient) {
    return;
  }

  // restart safety - never send again if already sent
  if (recipient.status === 'sent') {
    return;
  }

  if (recipient.status === 'failed' && recipient.errorType === 'permanent') {
    return;
  }

  const batch = await recipient.getBatch();
  const subject = batch ? batch.subject : '(no subject)';
  const text =
    'Hi ' +
    recipient.name +
    ',\n\n' +
    subject +
    '\n\nSent via MailBatch.';

  try {
    const result = await sendEmail({ to: recipient.email, subject, text });

    recipient.status = 'sent';
    recipient.attempts = recipient.attempts + 1;
    recipient.messageId = result.messageId;
    recipient.sentAt = new Date();
    recipient.lastError = null;
    recipient.errorType = null;
    await recipient.save();
  } catch (err) {
    recipient.attempts = recipient.attempts + 1;
    recipient.lastError = err.message || 'send failed';

    if (err.code === 'PERMANENT') {
      recipient.status = 'failed';
      recipient.errorType = 'permanent';
      await recipient.save();
      // dont throw - permanent should not retry
      return;
    }

    // temporary
    recipient.errorType = 'temporary';

    if (recipient.attempts >= 3) {
      recipient.status = 'failed';
      await recipient.save();
      return;
    }

    // keep pending and let bullmq retry
    recipient.status = 'pending';
    await recipient.save();
    throw err;
  }
}

async function startWorker() {
  await sequelize.authenticate();
  console.log('Worker DB connected');

  const worker = new Worker(QUEUE_NAME, processJob, {
    connection,
    concurrency: 2,
    limiter: {
      max: Number(process.env.EMAIL_RATE_MAX || 5),
      duration: Number(process.env.EMAIL_RATE_DURATION_MS || 1000),
    },
  });

  worker.on('completed', (job) => {
    console.log('done job', job.id);
  });

  worker.on('failed', (job, err) => {
    console.log('failed job', job && job.id, err.message);
  });

  console.log('Worker listening on queue', QUEUE_NAME);
  console.log('Mail mode:', smtpEnabled() ? 'SMTP (real email)' : 'FAKE (no real email)');
}

startWorker().catch((err) => {
  console.error('Worker failed to start', err);
  process.exit(1);
});
