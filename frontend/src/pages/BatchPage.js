import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getBatch, retryFailed } from '../api';

function BatchPage() {
  const { id } = useParams();
  const [batch, setBatch] = useState(null);
  const [error, setError] = useState('');
  const [retryMsg, setRetryMsg] = useState('');
  const [retrying, setRetrying] = useState(false);

  async function load() {
    try {
      const data = await getBatch(id);
      setBatch(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [id]);

  async function onRetry() {
    setRetrying(true);
    setRetryMsg('');
    try {
      const data = await retryFailed(id);
      setRetryMsg('Requeued: ' + data.requeued);
      await load();
    } catch (err) {
      setRetryMsg(err.message);
    } finally {
      setRetrying(false);
    }
  }

  if (error) {
    return (
      <div className="box">
        <div className="error">{error}</div>
        <Link to="/">Back</Link>
      </div>
    );
  }

  if (!batch) {
    return <div className="box">Loading...</div>;
  }

  return (
    <div className="box">
      <p>
        <Link to="/">← Back</Link>
      </p>
      <h1>{batch.subject}</h1>
      <p className="muted">Batch #{batch.id} (auto refresh every 3s)</p>

      <div className="counts">
        <div>Pending: {batch.counts.pending}</div>
        <div>Sent: {batch.counts.sent}</div>
        <div>Failed: {batch.counts.failed}</div>
        <div>Total: {batch.counts.total}</div>
      </div>

      <p className="muted">
        <strong>Sent</strong> means the message was accepted by the SMTP server.
        If the mailbox does not exist but the domain is valid, the provider may
        accept it first and bounce later. Those delayed bounces may not appear here.
      </p>

      <button type="button" onClick={onRetry} disabled={retrying}>
        {retrying ? 'Retrying...' : 'Retry failed'}
      </button>
      {retryMsg && <p>{retryMsg}</p>}

      <h2>All recipients</h2>
      <ul className="batch-list">
        {(batch.recipients || []).map((r) => (
          <li key={r.email}>
            <strong>{r.email}</strong> — {r.status}
            {r.reason ? ` (${r.reason})` : ''}
            {r.attempts ? ` · attempts: ${r.attempts}` : ''}
          </li>
        ))}
      </ul>

      <h2>Send failures</h2>
      <p className="muted">
        Lists recipients the worker marked as failed (missing MX / invalid domain /
        permanent bounce / SMTP rejection). Emails rejected during batch creation
        (invalid format or duplicates) are not shown here.
      </p>
      {!batch.failures.length && <p className="muted">No send failures yet.</p>}
      <ul>
        {batch.failures.map((f) => (
          <li key={f.email + f.attempts}>
            <strong>{f.email}</strong> — {f.reason} (attempts: {f.attempts})
          </li>
        ))}
      </ul>
    </div>
  );
}

export default BatchPage;
