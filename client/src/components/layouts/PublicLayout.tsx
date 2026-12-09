import { type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, LogIn } from 'lucide-react';

interface PublicLayoutProps {
  children: ReactNode;
  showHeader?: boolean;
}

function PublicLayout({ children, showHeader = true }: PublicLayoutProps) {
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';

  return (
    <div className="public-page min-h-screen flex flex-col relative z-10">
      {showHeader && (
        <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm transition-all">
          <div className="page-container">
            <div className="flex justify-between items-center h-14">
              <Link to="/" className="flex items-center gap-2.5 group min-w-0">
                <div className="bg-primary p-1.5 rounded-lg shadow-sm group-hover:bg-primary-hover transition-colors shrink-0">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-lg font-bold text-slate-800 tracking-tight">Cadence</span>
                  <span className="hidden sm:inline-flex text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary-light text-primary border border-primary/25 shrink-0">
                    PM Command
                  </span>
                </div>
              </Link>

              <nav className="flex items-center space-x-2 sm:space-x-3">
                <Link
                  to="/"
                  className="hidden md:inline-flex text-xs font-semibold text-slate-600 hover:text-primary transition-colors px-2 py-1"
                >
                  Overview
                </Link>

                {!isLoginPage && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </Link>
                )}
              </nav>
            </div>
          </div>
        </header>
      )}
      <main className="flex-1">
        <div className="page-container py-3 sm:py-4">{children}</div>
      </main>
    </div>
  );
}

export default PublicLayout;
