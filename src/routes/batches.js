const express = require('express');
const { Batch, Recipient, sequelize } = require('../models');
const auth = require('../middleware/auth');
const { cleanRecipients } = require('../utils');
const { addEmailJob } = require('../queue');

const router = express.Router();

router.use(auth);

async function getCounts(batchId) {
  const rows = await Recipient.findAll({
    where: { batchId },
    attributes: [
      'status',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
    ],
    group: ['status'],
    raw: true,
  });

  const counts = { pending: 0, sent: 0, failed: 0, total: 0 };
  for (const row of rows) {
    counts[row.status] = Number(row.count);
    counts.total += Number(row.count);
  }
  return counts;
}

// helper so we dont leak other users batches
async function findOwnBatch(batchId, userId) {
  return Batch.findOne({ where: { id: batchId, userId } });
}

router.post('/', async (req, res) => {
  try {
    const subject = (req.body.subject || '').trim();
    const recipients = req.body.recipients;

    if (!subject) {
      return res.status(400).json({ error: 'subject is required' });
    }
    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: 'recipients array is required' });
    }

    const { accepted, rejected, rejectedList } = cleanRecipients(recipients);

    if (accepted.length === 0) {
      return res.status(400).json({
        error: 'No valid recipients',
        accepted: 0,
        rejected,
        rejectedList,
      });
    }

    if (accepted.length > 1000) {
      return res.status(400).json({ error: 'Max 1000 recipients allowed' });
    }

    const result = await sequelize.transaction(async (t) => {
      const batch = await Batch.create(
        { userId: req.user.id, subject },
        { transaction: t }
      );

      const rows = accepted.map((r) => ({
        batchId: batch.id,
        name: r.name,
        email: r.email,
        status: 'pending',
        attempts: 0,
      }));

      const created = await Recipient.bulkCreate(rows, { transaction: t });
      return { batch, created };
    });

    // enqueue after commit
    for (const rec of result.created) {
      await addEmailJob(rec.id);
    }

    return res.status(201).json({
      batchId: result.batch.id,
      accepted: accepted.length,
      rejected,
      rejectedList,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not create batch' });
  }
});

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const offset = (page - 1) * limit;

    const { rows, count } = await Batch.findAndCountAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    const data = [];
    for (const batch of rows) {
      const counts = await getCounts(batch.id);
      data.push({
        id: batch.id,
        subject: batch.subject,
        createdAt: batch.createdAt,
        counts,
      });
    }

    return res.json({
      data,
      pagination: {
        page,
        limit,
        totalItems: count,
        totalPages: Math.ceil(count / limit) || 1,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not list batches' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const batch = await findOwnBatch(req.params.id, req.user.id);
    if (!batch) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    const counts = await getCounts(batch.id);

    const allRows = await Recipient.findAll({
      where: { batchId: batch.id },
      attributes: ['name', 'email', 'status', 'lastError', 'attempts', 'errorType'],
      order: [['id', 'ASC']],
    });

    const recipients = allRows.map((r) => ({
      name: r.name,
      email: r.email,
      status: r.status,
      reason: r.lastError || null,
      attempts: r.attempts,
      errorType: r.errorType,
    }));

    const failures = recipients
      .filter((r) => r.status === 'failed')
      .map((r) => ({
        email: r.email,
        reason: r.reason || 'failed',
        attempts: r.attempts,
      }));

    return res.json({
      id: batch.id,
      subject: batch.subject,
      counts,
      recipients,
      failures,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not get batch' });
  }
});

router.post('/:id/retry-failed', async (req, res) => {
  try {
    const batch = await findOwnBatch(req.params.id, req.user.id);
    if (!batch) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    // only temporary failures
    const temps = await Recipient.findAll({
      where: {
        batchId: batch.id,
        status: 'failed',
        errorType: 'temporary',
      },
    });

    for (const rec of temps) {
      rec.status = 'pending';
      rec.attempts = 0;
      rec.lastError = null;
      rec.errorType = null;
      await rec.save();
      await addEmailJob(rec.id);
    }

    return res.json({ requeued: temps.length });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not retry failed' });
  }
});

module.exports = router;
