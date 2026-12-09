import React, { useState } from 'react';
import {
  CheckCircle2,
  Lock,
  LogIn,
  LogOut,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import type { AuthUser } from '../types';

interface AccountViewProps {
  currentUser: AuthUser | null;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
  onOpenAdminPanel?: () => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  currentUser,
  onAuthSuccess,
  onLogout,
  onOpenAdminPanel,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register' ? { name, mobile, password } : { mobile, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setError(data.error || 'Authentication failed. Please check your details.');
      } else {
        setPassword('');
        setSuccessMsg(
          mode === 'register'
            ? 'Account created and saved securely.'
            : `Welcome back, ${data.user.name}!`
        );
        onAuthSuccess(data.token, data.user);
      }
    } catch {
      setError('Network error while connecting to Cricbrikzo server.');
    } finally {
      setSubmitting(false);
    }
  };

  if (currentUser) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-full bg-[#009270]/15 text-[#009270] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white truncate">
                {currentUser.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-mono-num">
                {currentUser.mobile}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold ${
              currentUser.isAdmin
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-[#009270] dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {currentUser.isAdmin ? 'Admin Account' : 'Verified Member'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Full Name
            </div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              {currentUser.name}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Mobile Number
            </div>
            <div className="mt-1 font-mono-num font-semibold text-slate-900 dark:text-slate-100">
              {currentUser.mobile}
            </div>
          </div>
        </div>

        {successMsg && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300">
            {successMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {currentUser.isAdmin && onOpenAdminPanel ? (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#009270] hover:bg-[#007a5e] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Admin &amp; Scorer Panel
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs max-w-lg mx-auto">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white">
            {mode === 'login' ? 'Member Sign In' : 'Create Cricbrikzo Account'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {mode === 'login'
              ? 'Sign in with your mobile number and password'
              : 'Register with your name, mobile number, and password'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0E151D] mb-5">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'login'
              ? 'bg-white dark:bg-[#131B24] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'register'
              ? 'bg-white dark:bg-[#131B24] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'register' && (
          <div>
            <label
              htmlFor="auth-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#009270]/40"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="auth-mobile"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Mobile Number
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="auth-mobile"
              type="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="e.g. 9876543210"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] pl-9 pr-3.5 py-2.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#009270]/40"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#009270]/40"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-lg bg-[#009270] hover:bg-[#007a5e] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
        </button>
      </form>
    </div>
  );
};
