import { Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import BatchPage from './pages/BatchPage';

function PrivateRoute({ children }) {
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function TopBar() {
  const navigate = useNavigate();
  const email = localStorage.getItem('email');

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('email');
    navigate('/login');
  }

  if (!localStorage.getItem('token')) return null;

  return (
    <div className="topbar">
      <Link to="/">MailBatch</Link>
      <div>
        <span className="muted">{email}</span>
        <button type="button" className="linkish" onClick={logout}>
          Logout
        </button>
      </div>
    </div>
  );
}

function App() {
  return (
    <div className="page">
      <TopBar />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <PrivateRoute>
              <HomePage />
            </PrivateRoute>
          }
        />
        <Route
          path="/batches/:id"
          element={
            <PrivateRoute>
              <BatchPage />
            </PrivateRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default App;
