import { Compass, Lock } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { normalizeApiError } from '../../services/apiClient';

export function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/console" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate('/console');
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#080d1a] flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-xl bg-teal-500/15 border border-teal-500/40 flex items-center justify-center mx-auto">
            <Compass className="w-6 h-6 text-teal-400" />
          </div>
          <h1 className="text-xl font-bold tracking-wider text-slate-100">NAVORA</h1>
          <p className="text-xs text-slate-400">
            Navigate by Intent · Enterprise Operations Control Plane
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-slate-300 mb-1.5">
              Work Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="support@navora.dev"
              className="w-full rounded-lg bg-[#080d1a] border border-[#1e293b] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-slate-300 mb-1.5">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-lg bg-[#080d1a] border border-[#1e293b] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full py-2.5">
            <Lock className="w-4 h-4" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>

        <p className="text-[11px] text-center text-slate-500">
          Protected by httpOnly JWT sessions, double-submit CSRF, and server-side RBAC.
        </p>
      </Card>
    </main>
  );
}
