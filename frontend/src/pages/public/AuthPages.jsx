import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { KeyRound, UserPlus } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Button, Badge } from '../../components/ui/Primitives';

const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@gramaforge.demo', pass: 'Demo@123' },
  { role: 'Cluster Admin (Erode)', email: 'admin.erode@gramaforge.demo', pass: 'Demo@123' },
  { role: 'Cluster Admin (Kanchipuram)', email: 'admin.kanchi@gramaforge.demo', pass: 'Demo@123' },
  { role: 'Artisan (Tamil/EN)', email: 'artisan1@gramaforge.demo', pass: 'Demo@123' },
  { role: 'Customer', email: 'customer1@gramaforge.demo', pass: 'Demo@123' },
  { role: 'Supplier', email: 'supplier1@gramaforge.demo', pass: 'Demo@123' },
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
  const { register, handleSubmit, setValue, formState: { isSubmitting } } = useForm();

  const onSubmit = async (values) => {
    try {
      const user = await login(values.email, values.password);
      toast(`Welcome back, ${user.name}`, 'success');
      navigate(roleHome(user.role));
    } catch (err) {
      const message = err.response?.data?.message
        || (err.response ? 'Login failed' : 'Could not reach the login service. Check your connection and try again.');
      toast(message, 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-12 px-4 grid md:grid-cols-2 gap-6 items-start">
      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-emerald-600" />
          <h1 className="text-xl font-bold">Sign in to GramaForge AI</h1>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Email</label>
            <input
              type="email"
              required
              {...register('email')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password</label>
            <input
              type="password"
              required
              {...register('password')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm"
            />
          </div>
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>
        <p className="text-xs text-slate-500">
          New to GramaForge? <Link to="/register" className="text-emerald-600 font-semibold">Create an account</Link>
        </p>
      </Card>

      <Card className="p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">Development Demo Accounts</h2>
          <Badge variant="amber">Dev Only</Badge>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Click any seeded role below to autofill credentials (password: <code>Demo@123</code>).
        </p>
        <div className="space-y-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => {
                setValue('email', acc.email);
                setValue('password', acc.pass);
              }}
              className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 hover:border-emerald-500 text-xs flex items-center justify-between"
            >
              <span className="font-semibold">{acc.role}</span>
              <span className="text-slate-500">{acc.email}</span>
            </button>
          ))}
        </div>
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
                <option value="cluster_admin">Cluster Admin</option>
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
          {['artisan', 'cluster_admin'].includes(selectedRole) && clusters.length > 0 && (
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
