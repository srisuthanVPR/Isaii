import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff, Factory, KeyRound, UserPlus } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Button } from '../../components/ui/Primitives';

const WORKSPACES = [
  { role: 'super_admin', label: 'Super Admin', description: 'Oversee clusters, organization-wide analytics and system activity.' },
  { role: 'cluster_admin', label: 'Cluster Admin', description: 'Manage orders, inventory, workers and production in your assigned cluster.' },
  { role: 'artisan', label: 'Artisan', description: 'See assignments, log production and track your earnings.' },
  { role: 'customer', label: 'Customer', description: 'Order products, track deliveries and review quotations.' },
  { role: 'supplier', label: 'Supplier', description: 'Manage your catalogue, submit quotations and update deliveries.' },
];

export function roleHome(role) {
  if (role === 'super_admin' || role === 'cluster_admin') return '/admin/dashboard';
  if (role === 'artisan') return '/artisan/dashboard';
  if (role === 'customer') return '/customer/dashboard';
  if (role === 'supplier') return '/supplier/dashboard';
  return '/';
}

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm();
  const [workspace, setWorkspace] = useState('cluster_admin');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const selected = WORKSPACES.find(({ role }) => role === workspace);

  const onSubmit = async (values) => {
    setError('');
    try {
      const user = await login(values.email, values.password);
      toast(`Welcome back, ${user.name}`, 'success');
      navigate(roleHome(user.role));
    } catch (err) {
      setError(err.response?.data?.message
        || (err.response ? 'Sign-in failed. Try again.' : 'The sign-in service could not be reached. Check your connection and try again.'));
    }
  };

  return (
    <div className="app-content mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 md:grid-cols-[1fr_1fr] md:py-14">
      <section className="app-sidebar handloom-pattern flex flex-col justify-between gap-10 rounded-2xl p-7 sm:p-10" aria-labelledby="workspace-intro">
        <div className="flex items-center gap-3">
          <span className="brand-mark grid h-10 w-10 place-items-center rounded-xl"><Factory size={20} aria-hidden="true" /></span>
          <span className="font-semibold text-white">GramaForge AI</span>
        </div>
        <div>
          <h2 id="workspace-intro" className="max-w-md text-3xl font-bold tracking-tight text-white md:text-4xl">Plan, make and deliver from one workspace.</h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Coordinate textile orders, artisan capacity, materials and quality across your manufacturing network.
          </p>
        </div>
      </section>
      <Card className="space-y-5 p-6 sm:p-9">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sign in to GramaForge AI</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Your account determines which workspace you can access.</p>
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold">Workspace guide</legend>
          <div className="flex flex-wrap gap-2">
            {WORKSPACES.map(({ role, label }) => (
              <label key={role} className="cursor-pointer">
                <input className="peer sr-only" type="radio" name="workspace" value={role}
                  checked={workspace === role} onChange={() => setWorkspace(role)} />
                <span className="inline-flex rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-800 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600 dark:border-slate-700 dark:peer-checked:bg-emerald-950 dark:peer-checked:text-emerald-200">{label}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400" aria-live="polite">{selected.description}</p>
        </fieldset>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="sign-in-email" className="mb-1 block text-xs font-medium">Email</label>
            <input id="sign-in-email" type="email" required autoComplete="username" {...register('email')}
              className="w-full rounded-lg border px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label htmlFor="sign-in-password" className="mb-1 block text-xs font-medium">Password</label>
            <div className="relative">
              <input id="sign-in-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" {...register('password')}
                className="w-full rounded-lg border py-2.5 pl-3 pr-12 text-sm" />
              <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-slate-500 hover:text-emerald-700">
                {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <Button type="submit" disabled={isSubmitting} className="w-full">
            <KeyRound size={16} aria-hidden="true" /> {isSubmitting ? 'Signing in?' : 'Sign In'}
          </Button>
        </form>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          New to GramaForge? <Link to="/register" className="font-semibold text-emerald-700 dark:text-emerald-300">Create an account</Link>
        </p>
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [clusters, setClusters] = useState([]);
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({
    defaultValues: { role: 'customer', preferredLanguage: 'en' },
  });

  const selectedRole = watch('role');

  useEffect(() => {
    api.get('/clusters?publicOnly=true').then((r) => setClusters(r.data.data || [])).catch(() => {});
  }, []);

  const onSubmit = async (values) => {
    try {
      const user = await registerUser(values);
      toast('Account created successfully', 'success');
      navigate(roleHome(user.role));
    } catch (err) {
      toast(err.response?.data?.message || 'Registration failed', 'error');
    }
  };

  return (
    <div className="max-w-lg mx-auto py-12 px-4">
      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-emerald-600" />
          <h1 className="text-xl font-bold">Register Account</h1>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input required {...register('name')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email</label>
            <input type="email" required {...register('email')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password (min 6 chars)</label>
            <input type="password" minLength={6} required {...register('password')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Role</label>
              <select {...register('role')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                <option value="customer">Customer</option>
                <option value="artisan">Artisan</option>
                <option value="supplier">Supplier</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Language</label>
              <select {...register('preferredLanguage')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                <option value="en">English</option>
                <option value="ta">தமிழ் (Tamil)</option>
              </select>
            </div>
          </div>
          {selectedRole === 'artisan' && clusters.length > 0 && (
            <div>
              <label className="block text-xs font-medium mb-1">Manufacturing Cluster</label>
              <select {...register('clusterId')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                {clusters.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.village})
                  </option>
                ))}
              </select>
            </div>
          )}
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
