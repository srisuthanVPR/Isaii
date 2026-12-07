import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useThemeLang } from '../context/ThemeLangContext';
import { useAuth } from '../context/AuthContext';

export default function PublicLayout() {
  const { darkMode, toggleDarkMode, lang, setLang, t } = useThemeLang();
  const { user } = useAuth();

  const portalPath =
    user?.role === 'super_admin' || user?.role === 'cluster_admin'
      ? '/admin/dashboard'
      : user?.role === 'artisan'
      ? '/artisan/dashboard'
      : user?.role === 'customer'
      ? '/customer/dashboard'
      : user?.role === 'supplier'
      ? '/supplier/dashboard'
      : '/login';

  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f4] dark:bg-[#0c0f14]">
      <header className="border-b border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#131820] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#14532d] text-white flex items-center justify-center font-bold border border-amber-500/40">
              GF
            </div>
            <div>
              <span className="font-bold text-slate-900 dark:text-white">{t.appName}</span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {[
              { to: '/', label: 'Home' },
              { to: '/verify', label: 'Verify Product' },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  isActive
                    ? 'text-[#14532d] dark:text-emerald-400 font-semibold'
                    : 'text-slate-600 dark:text-zinc-300 hover:text-[#14532d]'
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
              className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 text-xs font-semibold"
            >
              {lang === 'en' ? 'தமிழ்' : 'ENG'}
            </button>
            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-stone-200 dark:border-zinc-700"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            {user ? (
              <Link
                to={portalPath}
                className="px-3.5 py-2 rounded-lg bg-[#14532d] hover:bg-emerald-900 text-white text-sm font-medium"
              >
                Open Workspace
              </Link>
            ) : (
              <>
                <Link to="/login" className="px-3 py-2 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:text-[#14532d]">
                  {t.common.login}
                </Link>
                <Link
                  to="/register"
                  className="px-3.5 py-2 rounded-lg bg-[#14532d] hover:bg-emerald-900 text-white text-sm font-medium"
                >
                  {t.common.register}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 dark:border-zinc-800 py-8 bg-white dark:bg-[#131820]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-zinc-400">
          <div>
            <strong>GramaForge AI</strong> — {t.tagline}
          </div>
          <div className="flex gap-5">
            <Link to="/" className="hover:text-[#14532d]">
              Home
            </Link>
            <Link to="/verify" className="hover:text-[#14532d]">
              Verify Product
            </Link>
            <Link to="/login" className="hover:text-[#14532d]">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[#14532d]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
