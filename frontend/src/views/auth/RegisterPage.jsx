import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  User, 
  Mail, 
  Phone, 
  Lock, 
  Eye, 
  EyeOff, 
  UserPlus, 
  Users, 
  UserCheck, 
  AlertCircle,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { authService } from '../../services/authService';
import { useApp } from '../../context/useApp';

export const RegisterPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { addToast, switchRole } = useApp();

  const [formData, setFormData] = useState({
    name: '',
    khmerName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: 'parent' // Strictly 'parent' | 'user' only
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.name.trim() || !formData.email.trim() || !formData.password.trim()) {
      setErrorMsg('Please complete all required fields (Full Name, Email, Password).');
      return;
    }

    if (formData.password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('Passwords do not match. Please verify both password entries.');
      return;
    }

    // Client-side guard against role tampering
    if (formData.role !== 'parent' && formData.role !== 'user') {
      setErrorMsg('Administrative, Teacher, and Student credentials cannot be registered publicly.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await authService.register(formData);
      addToast({
        type: 'success',
        title: 'Registration Successful',
        message: `Welcome to ECC, ${formData.name}! Your account has been created.`
      });

      switchRole(res.user.role);
      if (res.user.role === 'parent') {
        navigate('/parent/dashboard', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed. Please check your information.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title={t('auth.register_title', 'Create an ECC Account')}
      subtitle={t('auth.register_subtitle', 'Register for Parent Portal access or public course inquiries')}
    >
      {/* Information Banner regarding Role Policy */}
      <div className="mb-4 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/60 text-indigo-900 dark:text-indigo-200 text-xs flex items-start gap-2.5">
        <ShieldAlert size={16} className="shrink-0 mt-0.5 text-[#4338CA] dark:text-indigo-400" />
        <div className="text-[11px] leading-relaxed">
          <strong className="font-bold">Public Registration Notice:</strong> Only <strong>Parent / Guardian</strong> and <strong>General Visitor</strong> accounts can be registered publicly. Teacher and Student accounts are issued and provisioned directly by ECC Administration.
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
          <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span className="leading-relaxed">{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleRegister} className="space-y-3.5 text-xs">
        {/* Account Type Selection (Parent vs General User Only) */}
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            I am registering as:
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setFormData((prev) => ({ ...prev, role: 'parent' }))}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                formData.role === 'parent'
                  ? 'border-[#4338CA] bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-[#4338CA]'
                  : 'border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              <Users size={16} className="mb-1 text-[#4338CA] dark:text-indigo-400" />
              <div className="font-bold text-xs">Parent / Guardian</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Track child learning & fees</div>
            </button>

            <button
              type="button"
              onClick={() => setFormData((prev) => ({ ...prev, role: 'user' }))}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                formData.role === 'user'
                  ? 'border-[#4338CA] bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-[#4338CA]'
                  : 'border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              <UserCheck size={16} className="mb-1 text-slate-600 dark:text-slate-300" />
              <div className="font-bold text-xs">General Visitor</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Explore courses & pricing</div>
            </button>
          </div>
        </div>

        {/* Full Name & Khmer Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Full Name (English) *
            </label>
            <div className="relative">
              <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                required
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g. Kalyan Meas"
                className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Khmer Name (Optional)
            </label>
            <input
              type="text"
              name="khmerName"
              value={formData.khmerName}
              onChange={handleChange}
              placeholder="e.g. ម៉ាស កល្យាណ"
              className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white font-siemreap text-xs focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA]"
            />
          </div>
        </div>

        {/* Email & Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Email Address *
            </label>
            <div className="relative">
              <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="email"
                required
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="parent@gmail.com"
                className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Phone Number *
            </label>
            <div className="relative">
              <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="tel"
                required
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+855 12 345 678"
                className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA]"
              />
            </div>
          </div>
        </div>

        {/* Password & Confirm */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Password (Min 6 chars) *
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Min 6 characters"
                className="w-full min-h-[42px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Confirm Password *
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={6}
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Confirm password"
                className="w-full min-h-[42px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B] text-slate-900 dark:text-white text-xs focus:outline-hidden focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4338CA]"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
              >
                {showConfirmPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full min-h-[44px] mt-2 rounded-xl bg-[#4338CA] hover:bg-[#3730A3] active:bg-[#312E81] text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Creating Account...</span>
            </>
          ) : (
            <>
              <UserPlus size={16} />
              <span>Complete Registration</span>
            </>
          )}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-200/60 dark:border-[#29364D]/60 text-center">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-[#4338CA] dark:text-indigo-400 hover:underline">
            Sign In to Portal
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
};

