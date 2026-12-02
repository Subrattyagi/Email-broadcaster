// basic email check - needs something like user@domain.tld
function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const e = email.trim();
  // intentionally simple, enough to reject neha@example
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

function cleanRecipients(recipients) {
  const accepted = [];
  const rejectedList = [];
  const seen = new Set();

  if (!Array.isArray(recipients)) {
    return { accepted, rejected: 0, rejectedList };
  }

  for (const r of recipients) {
    const name = r && r.name != null ? String(r.name).trim() : '';
    const email = r && r.email != null ? String(r.email).trim() : '';

    if (!name || !email) {
      rejectedList.push({ email: email || '(empty)', reason: 'name or email missing' });
      continue;
    }

    if (!isValidEmail(email)) {
      rejectedList.push({ email, reason: 'invalid email format' });
      continue;
    }

    const key = email.toLowerCase();
    if (seen.has(key)) {
      rejectedList.push({ email: key, reason: 'duplicate' });
      continue;
    }

    seen.add(key);
    accepted.push({ name, email: key });
  }

  return { accepted, rejected: rejectedList.length, rejectedList };
}

module.exports = {
  isValidEmail,
  cleanRecipients,
};
