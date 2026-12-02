import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createBatch, listBatches } from '../api';

function parseLines(text) {
  const lines = text.split('\n');
  const recipients = [];
  const skipped = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(',');
    if (parts.length < 2) {
      // must be: Name,email@domain.com
      skipped.push(trimmed);
      continue;
    }
    const name = parts[0].trim();
    const email = parts.slice(1).join(',').trim();
    recipients.push({ name, email });
  }

  return { recipients, skipped };
}

function HomePage() {
  const [subject, setSubject] = useState('');
  const [raw, setRaw] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [batches, setBatches] = useState([]);
  const [listError, setListError] = useState('');

  async function loadBatches() {
    try {
      const data = await listBatches();
      setBatches(data.data || []);
      setListError('');
    } catch (err) {
      setListError(err.message);
    }
  }

  useEffect(() => {
    loadBatches();
  }, []);

  async function onCreate(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);

    try {
      const { recipients, skipped } = parseLines(raw);
      if (!recipients.length) {
        setError(
          skipped.length
            ? 'Each line must be: Name,email@domain.com'
            : 'Add at least one name,email line'
        );
        setLoading(false);
        return;
      }

      const data = await createBatch(subject, recipients);
      if (skipped.length) {
        data.parseSkipped = skipped;
      }
      setResult(data);
      setSubject('');
      setRaw('');
      await loadBatches();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="box">
        <h1>Create batch</h1>
        <form onSubmit={onCreate}>
          <label>
            Subject
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </label>
          <label>
            Recipients (one name,email per line)
            <textarea
              rows={8}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={'Aarav Sharma,aarav@example.com'}
              required
            />
          </label>
          {error && <div className="error">{error}</div>}
          {result && (
            <div className="ok">
              <div>
                Batch #{result.batchId} — accepted: {result.accepted}, rejected:{' '}
                {result.rejected}{' '}
                <Link to={'/batches/' + result.batchId}>Open</Link>
              </div>
              {result.rejectedList && result.rejectedList.length > 0 && (
                <ul>
                  {result.rejectedList.map((r, i) => (
                    <li key={i}>
                      {r.email} — {r.reason}
                    </li>
                  ))}
                </ul>
              )}
              {result.parseSkipped && result.parseSkipped.length > 0 && (
                <div className="error">
                  Skipped (use Name,email format): {result.parseSkipped.join(' | ')}
                </div>
              )}
            </div>
          )}
          <button disabled={loading} type="submit">
            {loading ? 'Creating...' : 'Submit batch'}
          </button>
        </form>
      </div>

      <div className="box">
        <h2>Your batches</h2>
        {listError && <div className="error">{listError}</div>}
        {!batches.length && !listError && <p className="muted">No batches yet.</p>}
        <ul className="batch-list">
          {batches.map((b) => (
            <li key={b.id}>
              <Link to={'/batches/' + b.id}>{b.subject}</Link>
              <span className="muted">
                {' '}
                sent {b.counts.sent} / failed {b.counts.failed} / pending{' '}
                {b.counts.pending}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default HomePage;
