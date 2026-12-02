const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:4000';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const token = getToken();
  if (token) {
    headers.Authorization = 'Bearer ' + token;
  }

  const res = await fetch(API_URL + path, {
    ...options,
    headers,
  });

  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }

  if (!res.ok) {
    const msg = (data && data.error) || 'Request failed';
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  return data;
}

export function login(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function createBatch(subject, recipients) {
  return request('/batches', {
    method: 'POST',
    body: JSON.stringify({ subject, recipients }),
  });
}

export function listBatches() {
  return request('/batches');
}

export function getBatch(id) {
  return request('/batches/' + id);
}

export function retryFailed(id) {
  return request('/batches/' + id + '/retry-failed', {
    method: 'POST',
  });
}
