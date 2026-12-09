import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { Home, LayoutDashboard, LogIn } from 'lucide-react';
import { UserContext } from '../../context/UserContext';

function NotFound() {
  const { user } = useContext(UserContext);

  return (
    <div className="min-h-screen bg-app-bg flex items-center justify-center px-4 py-12">
      <div className="text-center max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-card p-6 sm:p-8">
        <div className="text-6xl sm:text-7xl font-extrabold text-primary/25 select-none mb-2">
          404
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 mb-2">Page not found</h1>
        <p className="text-sm text-slate-500 mb-6">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
          {user ? (
            <Link to="/dashboard" className="btn-primary inline-flex items-center justify-center gap-2">
              <LayoutDashboard className="w-4 h-4" />
              Go to Dashboard
            </Link>
          ) : (
            <Link to="/login" className="btn-primary inline-flex items-center justify-center gap-2">
              <LogIn className="w-4 h-4" />
              Sign In
            </Link>
          )}
          <Link to="/" className="btn-secondary inline-flex items-center justify-center gap-2">
            <Home className="w-4 h-4" />
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default NotFound;
