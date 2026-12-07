import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  LogIn, 
  ShieldCheck, 
  Users, 
  GraduationCap, 
  UserCheck, 
  Sparkles,
  BookOpen,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/useApp';

export const LoginPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast, switchRole } = useApp();
  const { login: authLogin, demoLogin: authDemoLogin } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Enforce demo login visibility: strictly disabled in production builds.
  // In local development, it is only available when explicitly enabled via VITE_ENABLE_DEMO_LOGIN=true.
  const showDemoRoles = Boolean(
    import.meta.env.DEV && 
    (import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true' || import.meta.env.VITE_DEMO_LOGIN_ENABLED === 'true')
  );

  const redirectByRole = (role) => {
    switchRole(role);
    const from = location.state?.from?.pathname || null;
    if (role === 'admin' || role === 'teacher') {
      navigate(from || '/admin/dashboard', { replace: true });
    } else if (role === 'parent') {
      navigate('/parent/dashboard', { replace: true });
    } else if (role === 'student') {
      navigate('/student/dashboard', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Please enter both your identifier (email, phone, or Student ID) and password.');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');

    try {
      const res = await authLogin({ identifier: identifier.trim(), password });
      addToast({
        type: 'success',
        title: 'Authentication Successful',
        message: res.message
      });
      redirectByRole(res.user.role);
    } catch (err) {
      setErrorMsg(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async (roleName) => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await authDemoLogin(roleName);
      addToast({
        type: 'success',
        title: 'Demo Session Started',
        message: res.message
      });
      redirectByRole(res.user.role);
    } catch (err) {
      setErrorMsg(err.message || 'Demo login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title={t('auth.login_title', 'Sign In to ECC EduManage')}
      subtitle={t('auth.login_subtitle', 'Unified portal login for Administrators, Teachers, Parents, and Students')}
    >
      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2 animate-in fade-in duration-200">
          <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <div className="flex-1 leading-relaxed">{errorMsg}</div>
        </div>
      )}

      {/* Main Login Form */}
      <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Email, Phone, or Student ID
          </label>
          <div className="relative">
            <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. admin@ecc.edu.kh, +855 12 888 123, or STU-1020"
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white placeholder:text-slate-400 text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA] transition-all"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[11px] font-semibold text-[#4338CA] dark:text-indigo-400 hover:underline transition-colors"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white placeholder:text-slate-400 text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA] transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer p-1"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full min-h-[44px] rounded-xl bg-[#4338CA] hover:bg-[#3730A3] active:bg-[#312E81] text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Authenticating...</span>
            </>
          ) : (
            <>
              <LogIn size={16} />
              <span>Sign In</span>
            </>
          )}
        </button>
      </form>

      {/* Quick Demo Roles: Completely removed in production builds; visible in dev ONLY when explicitly enabled via VITE_ENABLE_DEMO_LOGIN=true */}
      {showDemoRoles && (
        <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-[#29364D]">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
              <Sparkles size={14} className="text-amber-500" />
              <span>Quick Demo Roles (Testing Mode):</span>
            </div>
            <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40">
              Dev Only
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => handleDemoLogin('admin')}
              className="p-2 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/50 flex items-center gap-1.5 transition-colors text-left cursor-pointer"
            >
              <ShieldCheck size={14} className="shrink-0" />
              <span className="truncate">Admin Portal</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('teacher')}
              className="p-2 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/60 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/50 flex items-center gap-1.5 transition-colors text-left cursor-pointer"
            >
              <BookOpen size={14} className="shrink-0" />
              <span className="truncate">Teacher</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('parent')}
              className="p-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center gap-1.5 transition-colors text-left cursor-pointer"
            >
              <Users size={14} className="shrink-0" />
              <span className="truncate">Parent Portal</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('student')}
              className="p-2 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/50 flex items-center gap-1.5 transition-colors text-left cursor-pointer"
            >
              <GraduationCap size={14} className="shrink-0" />
              <span className="truncate">Student Portal</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('user')}
              className="col-span-2 sm:col-span-1 p-2 rounded-xl border border-slate-200 dark:border-[#29364D] bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-[#CBD5E1] font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors text-left cursor-pointer"
            >
              <UserCheck size={14} className="shrink-0" />
              <span className="truncate">General Visitor</span>
            </button>
          </div>
        </div>
      )}

      {/* Separate Registration Flow */}
      <div className="mt-5 pt-4 border-t border-slate-200/60 dark:border-[#29364D]/60 space-y-2">
        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-bold text-[#4338CA] dark:text-indigo-400 hover:underline">
            Register for Parent or Visitor Account
          </Link>
        </p>
        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 leading-normal">
          Teacher and Student accounts are issued and authorized directly by ECC School Administration.
        </p>
      </div>
    </AuthLayout>
  );
};

