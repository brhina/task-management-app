import { useState, useContext, useMemo, useEffect, type FormEvent, type ChangeEvent } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Key,
  LogIn,
  Zap,
  Check,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import PublicLayout from '../../components/layouts/PublicLayout';
import { UserContext } from '../../context/UserContext';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import {
  validateEmail,
  validatePassword,
  getPasswordStrengthLabel,
  validateURL,
} from '../../utils/validation';
import LoadingSpinner from '../../components/common/LoadingSpinner';

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  profileImageUrl?: string;
  adminInviteToken?: string;
}

function SignUp() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('inviteToken') || searchParams.get('invite');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    profileImageUrl: '',
    adminInviteToken: '',
    inviteToken: inviteToken || '',
  });

  const [showAdminPasscode, setShowAdminPasscode] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [inviteStatus, setInviteStatus] = useState<'idle' | 'valid' | 'invalid'>('idle');

  const navigate = useNavigate();
  const { updateUser } = useContext(UserContext);

  useEffect(() => {
    if (inviteToken) {
      setFormData((prev) => ({ ...prev, inviteToken }));
      setInviteStatus('valid');
    }
  }, [inviteToken]);

  const passwordStrength = useMemo(() => {
    if (!formData.password) return null;
    return validatePassword(formData.password);
  }, [formData.password]);

  const passwordStrengthLabel = useMemo(() => {
    if (!passwordStrength) return null;
    return getPasswordStrengthLabel(passwordStrength);
  }, [passwordStrength]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (error) setError('');
    if (fieldErrors[name as keyof FieldErrors]) {
      setFieldErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name as keyof FieldErrors];
        return newErrors;
      });
    }

    if (name === 'email' && value && !validateEmail(value)) {
      setFieldErrors((prev) => ({ ...prev, email: 'Please enter a valid email address' }));
    }

    if (name === 'password' && value && passwordStrength && passwordStrength.score < 2) {
      setFieldErrors((prev) => ({ ...prev, password: 'Password is too weak' }));
    }

    if (name === 'confirmPassword' && value && formData.password && value !== formData.password) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match' }));
    }

    if (name === 'profileImageUrl' && value && !validateURL(value)) {
      setFieldErrors((prev) => ({ ...prev, profileImageUrl: 'Please enter a valid URL' }));
    }
  };

  const validateStep1 = () => {
    const errors: FieldErrors = {};

    if (!formData.name.trim()) {
      errors.name = 'Full name is required';
    }

    if (!formData.email.trim()) {
      errors.email = 'Email address is required';
    } else if (!validateEmail(formData.email)) {
      errors.email = 'Please enter a valid email address';
    }

    if (!formData.password) {
      errors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      errors.password = 'Password must be at least 6 characters long';
    }

    if (!formData.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password';
    } else if (formData.password !== formData.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }

    if (formData.profileImageUrl && !validateURL(formData.profileImageUrl)) {
      errors.profileImageUrl = 'Please enter a valid URL';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;

    setLoading(true);
    setError('');
    try {
      const signupData = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        ...(formData.profileImageUrl.trim() && {
          profileImageUrl: formData.profileImageUrl.trim(),
        }),
        ...(formData.adminInviteToken.trim() && {
          adminInviteToken: formData.adminInviteToken.trim(),
        }),
        ...(formData.inviteToken.trim() && {
          inviteToken: formData.inviteToken.trim(),
        }),
      };

      const response = await api.post(apiPaths.AUTH.signup, signupData);
      const { user, token } = response.data;
      updateUser({ ...user, token });
      navigate('/dashboard');
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const errorMessage =
        apiErr.response?.data?.message || apiErr.message || 'An error occurred during registration';
      setError(errorMessage);
      if (formData.inviteToken && errorMessage.toLowerCase().includes('invite')) {
        setInviteStatus('invalid');
      }
      setFormData((prev) => ({ ...prev, password: '', confirmPassword: '' }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-12 gap-6 items-center py-2 sm:py-4">
        {/* Left Side Info Panel */}
        <div className="lg:col-span-5 space-y-4 hidden lg:block pr-2">

          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight leading-tight">
            Launch Your Personal <br />
            <span className="bg-gradient-to-r from-primary to-indigo-600 bg-clip-text text-transparent">
              Project Hub Today
            </span>
          </h1>

          <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">
            Accept an invitation or initialize your workspace to coordinate projects, sprints, and team delivery.
          </p>

          <div className="space-y-3 pt-1">
            <div className="bg-white rounded-xl p-3.5 flex items-start gap-3 border border-gray-200 shadow-card transition-all hover:border-emerald-200">
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Structured PM Workflows</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Sprint execution, dependency tracking, automation rules, and real-time progress reporting built for managers.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl p-3.5 flex items-start gap-3 border border-gray-200 shadow-card transition-all hover:border-indigo-200">
              <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Focused Admin & Member Roles</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Streamlined Admin and Member roles keep project governance clear and task execution focused.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side Form Panel */}
        <div className="lg:col-span-7 max-w-xl mx-auto w-full">
          <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-card border border-gray-200 relative overflow-hidden">
            {/* Header */}
            <div className="text-center mb-4">
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">
                {inviteToken ? 'Join the Workspace' : 'Create Your Account'}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {inviteToken
                  ? 'Complete your profile to accept your invitation'
                  : 'Fill in your details to get started'}
              </p>
            </div>

            {/* Invite Token Banner */}
            {inviteToken && inviteStatus === 'valid' && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-bold text-xs">Invitation Active!</span>
                  <span className="block text-emerald-700 text-[11px]">
                    Complete details below to activate your account.
                  </span>
                </div>
              </div>
            )}

            {inviteToken && inviteStatus === 'invalid' && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <div>
                  <span className="font-bold text-xs">Invalid or Expired Invitation</span>
                  <span className="block text-rose-600 text-[11px]">
                    Please ask an Admin for a new invitation link.
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Account & Workspace Details */}
            <form className="space-y-3" onSubmit={handleSubmit}>
                {/* Full Name */}
                <div>
                  <label
                    htmlFor="name"
                    className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <User className="h-4 h-4" />
                    </div>
                    <input
                      id="name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      className={`w-full pl-9 pr-3 py-2.5 bg-white border text-slate-800 rounded-lg text-xs transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary ${
                        fieldErrors.name ? 'border-rose-400 ring-2 ring-rose-500/10' : 'border-gray-200'
                      }`}
                      placeholder="e.g. Alex Morgan"
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="mt-1 text-[11px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label
                    htmlFor="email"
                    className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1"
                  >
                    Work Email Address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <Mail className="h-4 h-4" />
                    </div>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={formData.email}
                      onChange={handleChange}
                      className={`w-full pl-9 pr-3 py-2.5 bg-white border text-slate-800 rounded-lg text-xs transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary ${
                        fieldErrors.email ? 'border-rose-400 ring-2 ring-rose-500/10' : 'border-gray-200'
                      }`}
                      placeholder="alex@company.com"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-[11px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                {/* Password & Confirm Password in 2 Cols */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="password"
                      className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="h-4 h-4" />
                      </div>
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={formData.password}
                        onChange={handleChange}
                        className={`w-full pl-9 pr-9 py-2.5 bg-white border text-slate-800 rounded-lg text-xs transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary ${
                          fieldErrors.password ? 'border-rose-400 ring-2 ring-rose-500/10' : 'border-gray-200'
                        }`}
                        placeholder="Min 6 characters"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-3.5 h-3.5" /> : <Eye className="h-3.5 h-3.5" />}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.password}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="confirmPassword"
                      className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="h-4 h-4" />
                      </div>
                      <input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        className={`w-full pl-9 pr-9 py-2.5 bg-white border text-slate-800 rounded-lg text-xs transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary ${
                          fieldErrors.confirmPassword
                            ? 'border-rose-400 ring-2 ring-rose-500/10'
                            : 'border-gray-200'
                        }`}
                        placeholder="Re-enter password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                      >
                        {showConfirmPassword ? <EyeOff className="h-3.5 h-3.5" /> : <Eye className="h-3.5 h-3.5" />}
                      </button>
                    </div>
                    {fieldErrors.confirmPassword && (
                      <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.confirmPassword}</p>
                    )}
                  </div>
                </div>

                {/* Password Strength Indicator */}
                {formData.password && passwordStrength && passwordStrengthLabel && (
                  <div className="pt-0.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] text-slate-500">Password strength:</span>
                      <span className={`text-[10px] font-semibold ${passwordStrengthLabel.color}`}>
                        {passwordStrengthLabel.label}
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1 overflow-hidden">
                      <div
                        className={`h-1 rounded-full transition-all duration-300 ${passwordStrengthLabel.bgColor}`}
                        style={{ width: `${(passwordStrength.score / 5) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                )}

                {/* Optional System Admin Passcode Accordion */}
                {!inviteToken && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAdminPasscode(!showAdminPasscode)}
                      className="text-[11px] font-medium text-slate-500 hover:text-primary flex items-center gap-1 transition-colors"
                    >
                      <Key className="w-3 h-3 text-slate-400" />
                      <span>Have an Admin Secret Passcode? (Optional)</span>
                      {showAdminPasscode ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>

                    {showAdminPasscode && (
                      <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                        <label
                          htmlFor="adminInviteToken"
                          className="block text-[10px] font-semibold text-slate-600 uppercase tracking-wider"
                        >
                          Admin Passcode
                        </label>
                        <input
                          id="adminInviteToken"
                          name="adminInviteToken"
                          type="text"
                          value={formData.adminInviteToken}
                          onChange={handleChange}
                          className="w-full px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-slate-800"
                          placeholder="e.g. ADMIN-SECRET-KEY-2026"
                        />
                        <p className="text-[10px] text-slate-500">
                          Optional: Registers your account with Admin access.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full py-2.5 rounded-xl flex justify-center items-center gap-2 text-xs font-semibold shadow-md disabled:opacity-60 disabled:cursor-not-allowed mt-3"
                >
                  {loading ? (
                    <>
                      <LoadingSpinner size="sm" text="" className="text-white" />
                      <span>{inviteToken ? 'Joining Workspace...' : 'Creating Account...'}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        {inviteToken
                          ? 'Complete Registration & Join'
                          : 'Create Account'}
                      </span>
                    </>
                  )}
                </button>
              </form>

            {/* Footer */}
            <div className="mt-4 pt-3 border-t border-gray-200 text-center">
              <p className="text-[11px] text-slate-500 mb-1.5">Already have an active account?</p>
              <Link
                to="/login"
                className="btn-secondary inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl text-xs font-semibold"
              >
                <LogIn className="w-3.5 h-3.5 text-slate-500" />
                <span>Sign In to Existing Account</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export default SignUp;
