async function main() {
  const base = 'http://localhost:4000';

  const reg = await fetch(base + '/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@example.com', password: 'secret123' }),
  });
  console.log('register', reg.status, await reg.json());

  const loginRes = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@example.com', password: 'secret123' }),
  });
  const login = await loginRes.json();
  console.log('login', loginRes.status, login.token ? 'got token' : login);

  const token = login.token;
  const batchRes = await fetch(base + '/batches', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    },
    body: JSON.stringify({
      subject: 'Demo batch',
      recipients: [
        { name: 'Aarav Sharma', email: 'aarav@example.com' },
        { name: 'Priya Verma', email: 'priya@example.com' },
        { name: 'Priya Verma', email: 'priya@example.com' },
        { name: 'Neha Singh', email: 'neha@example' },
        { name: 'Kabir Mehta', email: 'kabir@bounce.test' },
        { name: 'Ananya Iyer', email: 'ananya@example.com' },
      ],
    }),
  });
  const batch = await batchRes.json();
  console.log('create batch', batchRes.status, batch);

  // wait a bit for worker
  await new Promise((r) => setTimeout(r, 5000));

  const detailRes = await fetch(base + '/batches/' + batch.batchId, {
    headers: { Authorization: 'Bearer ' + token },
  });
  const detail = await detailRes.json();
  console.log('batch detail', JSON.stringify(detail, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
