const { Queue } = require('bullmq');
const IORedis = require('ioredis');

const connection = new IORedis({
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT || 6379),
  maxRetriesPerRequest: null,
});

const QUEUE_NAME = process.env.EMAIL_QUEUE_NAME || 'email-send';

const emailQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
});

async function addEmailJob(recipientId) {
  // unique job id so we dont spam same recipient accidentally
  await emailQueue.add(
    'send',
    { recipientId },
    { jobId: 'recipient-' + recipientId + '-' + Date.now() }
  );
}

module.exports = {
  connection,
  emailQueue,
  QUEUE_NAME,
  addEmailJob,
};
