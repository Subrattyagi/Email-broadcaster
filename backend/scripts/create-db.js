require('dotenv').config();
const mysql = require('mysql2/promise');

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    port: Number(process.env.DB_PORT || 3306),
  });

  const dbName = process.env.DB_NAME || 'mailbatch';
  await conn.query(
    'CREATE DATABASE IF NOT EXISTS `' + dbName + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
  );
  console.log('database ready:', dbName);
  await conn.end();
}

main().catch((err) => {
  console.error('failed:', err.message);
  process.exit(1);
});
