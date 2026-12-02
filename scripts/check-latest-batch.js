require('dotenv').config();
const { sequelize, Batch, Recipient } = require('../src/models');

async function main() {
  await sequelize.authenticate();
  const batch = await Batch.findOne({ order: [['id', 'DESC']] });
  if (!batch) {
    console.log('No batches found');
    return;
  }
  console.log('Latest batch:', batch.id, batch.subject);

  const rows = await Recipient.findAll({
    where: { batchId: batch.id },
    order: [['id', 'ASC']],
  });

  for (const r of rows) {
    console.log({
      id: r.id,
      email: r.email,
      status: r.status,
      attempts: r.attempts,
      errorType: r.errorType,
      lastError: r.lastError,
    });
  }

  await sequelize.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
