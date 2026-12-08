import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { DEMO_ACCOUNTS } from '../../utils/rbacConfig';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  UserPlus,
  LogIn,
  KeyRound,
} from 'lucide-react';

interface AuthPagesProps {
  onLoginSuccess?: () => void;
}

const DEPARTMENTS = [
  'Field Testing & Operations',
  'Substation Engineering',
  'Electrical Calibration Lab',
  'Human Resources',
  'Learning & Development',
  'Finance & Accounts',
  'Project Management',
];

export const AuthPages: React.FC<AuthPagesProps> = ({ onLoginSuccess }) => {
  const {
    authScreen,
    setAuthScreen,
    login,
    registerUser,
    requestPasswordReset,
    resetPasswordWithToken,
  } = useAuth();

  // Login State
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loginErrors, setLoginErrors] = useState<{
    identifier?: string;
    password?: string;
    form?: string;
  }>({});
  const [filledDemoEmail, setFilledDemoEmail] = useState<string | null>(null);
  const [signupRedirectBanner, setSignupRedirectBanner] = useState<string | null>(null);

  // Sign Up State
  const [fullName, setFullName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [designation, setDesignation] = useState('');
  const [signupRole, setSignupRole] = useState<'Employee' | 'Manager' | 'HR Manager'>('Employee');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [signupErrors, setSignupErrors] = useState<Record<string, string>>({});
  const [signupSuccess, setSignupSuccess] = useState(false);

  // Forgot Password State
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Reset Password State
  const [resetToken, setResetToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('token') || '';
  });
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showNewResetPass, setShowNewResetPass] = useState(false);
  const [resetSubmitError, setResetSubmitError] = useState('');
  const [resetComplete, setResetComplete] = useState(false);

  useEffect(() => {
    setLoginErrors({});
    setSignupErrors({});
    setResetError('');
    setResetSubmitError('');
  }, [authScreen]);

  const validateIdentifier = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return 'Email or Employee ID is required.';
    if (trimmed.includes('@')) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return 'Please enter a valid work email address.';
      }
    } else if (trimmed.length < 3) {
      return 'Enter a valid work email or Employee ID (e.g., ZKC-1007).';
    }
    return undefined;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupRedirectBanner(null);

    const idError = validateIdentifier(identifier);
    const passError = !password ? 'Password is required.' : undefined;

    if (idError || passError) {
      setLoginErrors({ identifier: idError, password: passError });
      return;
    }

    const result = await login(identifier, password, rememberMe);
    if (!result.success) {
      setLoginErrors({ form: result.error || 'Invalid credentials.' });
      return;
    }

    setLoginErrors({});
    if (onLoginSuccess) onLoginSuccess();
  };

  const handleSelectDemoAccount = (email: string, demoPassword: string) => {
    setIdentifier(email);
    setPassword(demoPassword);
    setFilledDemoEmail(email);
    setLoginErrors({});
    setSignupRedirectBanner(null);
  };

  const evaluatePasswordStrength = (pwd: string) => {
    let score = 0;
    if (pwd.length >= 8) score += 1;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
    if (/\d/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
    return score;
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};

    if (!fullName.trim() || fullName.trim().length < 2) {
      errs.fullName = 'Full name is required.';
    }
    if (!employeeId.trim() || !/^[A-Za-z0-9-]{4,20}$/.test(employeeId.trim())) {
      errs.employeeId = 'Enter a valid Employee ID (e.g., ZKC-1042).';
    }
    if (!workEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim())) {
      errs.workEmail = 'Enter a valid work email address.';
    }
    const cleanPhone = phone.replace(/[\s-]/g, '');
    if (!cleanPhone || !/^(\+91)?[6-9]\d{9}$/.test(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit mobile number.';
    }
    if (!department.trim()) {
      errs.department = 'Department is required.';
    }
    if (!designation.trim()) {
      errs.designation = 'Designation is required.';
    }
    if (!signupPassword) {
      errs.password = 'Password is required.';
    } else if (evaluatePasswordStrength(signupPassword) < 3) {
      errs.password =
        'Use at least 8 characters with uppercase, lowercase, and a number or symbol.';
    }
    if (!confirmPassword) {
      errs.confirmPassword = 'Please confirm your password.';
    } else if (signupPassword !== confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errs).length > 0) {
      setSignupErrors(errs);
      return;
    }

    const res = await registerUser({
      fullName,
      employeeId,
      workEmail,
      phone,
      department,
      designation,
      role: signupRole,
      password: signupPassword,
    });

    if (!res.success) {
      setSignupErrors({ form: res.error || 'Could not create account.' });
      return;
    }

    setSignupErrors({});
    setSignupSuccess(true);

    const registeredEmail = workEmail.trim().toLowerCase();
    setTimeout(() => {
      setSignupSuccess(false);
      setIdentifier(registeredEmail);
      setPassword('');
      setSignupRedirectBanner('Account created successfully. Please sign in with your new credentials.');
      setAuthScreen('login');
      setFullName('');
      setEmployeeId('');
      setWorkEmail('');
      setPhone('');
      setDesignation('');
      setSignupPassword('');
      setConfirmPassword('');
    }, 1400);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await requestPasswordReset(resetEmail);
    if (!res.success) {
      setResetError(res.error || 'Please enter a valid work email.');
      return;
    }
    setResetError('');
    if (res.resetToken) {
      setResetToken(res.resetToken);
    }
    setResetSent(true);
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetSubmitError('');

    if (!resetToken.trim()) {
      setResetSubmitError('Reset token is required.');
      return;
    }
    if (!newResetPassword || evaluatePasswordStrength(newResetPassword) < 3) {
      setResetSubmitError(
        'Use at least 8 characters with uppercase, lowercase, and a number or symbol.'
      );
      return;
    }
    if (newResetPassword !== confirmResetPassword) {
      setResetSubmitError('Passwords do not match.');
      return;
    }

    const res = await resetPasswordWithToken(resetToken.trim(), newResetPassword);
    if (!res.success) {
      setResetSubmitError(res.error || 'Invalid or expired reset token.');
      return;
    }

    setResetComplete(true);
    setNewResetPassword('');
    setConfirmResetPassword('');
  };

  const BrandHeader = () => (
    <div className="flex items-center gap-3.5 mb-6">
      <ZkcLogo size="md" surface="light" />
      <div>
        <div className="flex items-center gap-2">
          <span className="text-base font-bold tracking-wide text-slate-900">ZKC INDIA</span>
          <span className="text-[10px] font-semibold tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded uppercase">
            HRMS
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5">Enterprise Human Resource Management System</p>
      </div>
    </div>
  );

  const pwdStrength = evaluatePasswordStrength(signupPassword);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between font-sans selection:bg-emerald-500 selection:text-white">
      {/* Subtle Top Enterprise Accent Bar */}
      <div className="h-1 bg-gradient-to-r from-[#0b1329] via-emerald-600 to-blue-600" />

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        {authScreen === 'login' && (
          <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Login Form Card */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
              <BrandHeader />

              <div className="mb-5">
                <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                  Sign in to your account
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Enter your ZKC India work email or employee ID to access your workspace.
                </p>
              </div>

              {signupRedirectBanner && (
                <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{signupRedirectBanner}</span>
                </div>
              )}

              {loginErrors.form && (
                <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{loginErrors.form}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Email / Employee ID
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (loginErrors.identifier || loginErrors.form) {
                          setLoginErrors((prev) => ({
                            ...prev,
                            identifier: undefined,
                            form: undefined,
                          }));
                        }
                      }}
                      placeholder="name@zkcindia.com or ZKC-1007"
                      className={`w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border bg-white text-slate-900 placeholder-slate-400 focus:outline-none transition-colors ${
                        loginErrors.identifier
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-emerald-600'
                      }`}
                    />
                  </div>
                  {loginErrors.identifier && (
                    <p className="mt-1 text-xs text-rose-600">{loginErrors.identifier}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (loginErrors.password || loginErrors.form) {
                          setLoginErrors((prev) => ({
                            ...prev,
                            password: undefined,
                            form: undefined,
                          }));
                        }
                      }}
                      placeholder="Enter your password"
                      className={`w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border bg-white text-slate-900 placeholder-slate-400 focus:outline-none transition-colors ${
                        loginErrors.password
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-emerald-600'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {loginErrors.password && (
                    <p className="mt-1 text-xs text-rose-600">{loginErrors.password}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Remember Me</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setResetSent(false);
                      setResetEmail(identifier.includes('@') ? identifier : '');
                      setAuthScreen('forgot-password');
                    }}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs text-slate-600">
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => setAuthScreen('signup')}
                  className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  Sign Up
                </button>
              </div>
            </div>

            {/* Demo Accounts Helper Panel */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Demo Accounts</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Click any role below to populate the login form and test role-based access.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Role</th>
                      <th className="py-2.5 px-3 font-semibold">Email</th>
                      <th className="py-2.5 px-3 font-semibold">Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {DEMO_ACCOUNTS.map((acc) => {
                      const isSelected = filledDemoEmail === acc.email;
                      return (
                        <tr
                          key={acc.email}
                          onClick={() => handleSelectDemoAccount(acc.email, acc.password)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-emerald-50/70 text-slate-900'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                            {acc.role}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-blue-700 whitespace-nowrap">
                            {acc.email}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                            {acc.password}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filledDemoEmail && (
                <div className="mt-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-lg px-3 py-2 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Credentials populated for <strong>{filledDemoEmail}</strong>. Click{' '}
                    <strong>Login</strong> to continue.
                  </span>
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs text-slate-500">
                <div>
                  <div className="font-medium text-slate-700">Role-Specific Workspaces</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed">
                    Each account opens its tailored dashboard and permitted navigation modules.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-slate-700">Session Persistence</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed">
                    Sessions stay active across page refreshes until you explicitly sign out.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {authScreen === 'signup' && (
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <BrandHeader />
              <button
                type="button"
                onClick={() => setAuthScreen('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 py-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>
            </div>

            <div className="mb-5">
              <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                Create Employee HRMS Account
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Register your ZKC India employee profile. Administrative roles require IT provisioning.
              </p>
            </div>

            {signupSuccess && (
              <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-medium">Account created successfully.</span>
                </div>
                <span className="text-[11px] text-emerald-700">Redirecting to Login...</span>
              </div>
            )}

            {signupErrors.form && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{signupErrors.form}</span>
              </div>
            )}

            <form onSubmit={handleSignUpSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Karthik Nair"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none ${
                      signupErrors.fullName
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {signupErrors.fullName && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Employee ID *
                  </label>
                  <input
                    type="text"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="e.g., ZKC-1042"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-900 font-mono focus:outline-none ${
                      signupErrors.employeeId
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {signupErrors.employeeId && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.employeeId}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="name@zkcindia.com"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none ${
                      signupErrors.workEmail
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {signupErrors.workEmail && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.workEmail}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9845012345"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-900 tabular-nums focus:outline-none ${
                      signupErrors.phone
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {signupErrors.phone && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department *
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-emerald-600"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Designation *
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g., Substation Testing Engineer"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none ${
                      signupErrors.designation
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {signupErrors.designation && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.designation}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Account Role *
                  </label>
                  <select
                    value={signupRole}
                    onChange={(e) =>
                      setSignupRole(e.target.value as 'Employee' | 'Manager' | 'HR Manager')
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="Employee">Employee</option>
                    <option value="Manager">Manager</option>
                    <option value="HR Manager">HR Manager</option>
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Super Administrator and Finance Manager accounts are provisioned centrally by IT Administration.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showSignupPass ? 'text' : 'password'}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Min 8 chars, mixed case & number"
                      className={`w-full px-3 pr-9 py-2 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none ${
                        signupErrors.password
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-emerald-600'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPass((p) => !p)}
                      aria-label={showSignupPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showSignupPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {signupPassword && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <div className="flex-1 grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1 rounded-full ${
                              pwdStrength >= lvl
                                ? pwdStrength >= 3
                                  ? 'bg-emerald-500'
                                  : 'bg-amber-500'
                                : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10.5px] text-slate-500">
                        {pwdStrength <= 1
                          ? 'Weak'
                          : pwdStrength === 2
                          ? 'Fair'
                          : pwdStrength === 3
                          ? 'Good'
                          : 'Strong'}
                      </span>
                    </div>
                  )}
                  {signupErrors.password && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.password}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm Password *
                  </label>
                  <input
                    type={showSignupPass ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className={`w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none ${
                      signupErrors.confirmPassword
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {signupErrors.confirmPassword && (
                    <p className="mt-1 text-xs text-rose-600">{signupErrors.confirmPassword}</p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={signupSuccess}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Create Account</span>
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setAuthScreen('login')}
                className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                Sign In
              </button>
            </div>
          </div>
        )}

        {authScreen === 'forgot-password' && (
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
            <BrandHeader />

            <div className="mb-5">
              <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                Reset your password
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Enter your registered work email to receive password reset instructions.
              </p>
            </div>

            {resetSent ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Password reset instructions have been sent to your email.
                    </div>
                    <p className="mt-1 text-emerald-700">
                      Check the inbox for <strong>{resetEmail}</strong> and follow the verification link.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setResetComplete(false);
                    setAuthScreen('reset-password');
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
                >
                  Enter Reset Token &amp; Set New Password
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setResetSent(false);
                    setAuthScreen('login');
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors"
                >
                  Return to Login
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reset-email"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        if (resetError) setResetError('');
                      }}
                      placeholder="name@zkcindia.com"
                      className={`w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none ${
                        resetError
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-emerald-600'
                      }`}
                    />
                  </div>
                  {resetError && <p className="mt-1 text-xs text-rose-600">{resetError}</p>}
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Send Reset Link</span>
                </button>
              </form>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAuthScreen('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetComplete(false);
                  setAuthScreen('reset-password');
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
              >
                Have a reset token?
              </button>
            </div>
          </div>
        )}

        {authScreen === 'reset-password' && (
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
            <BrandHeader />

            <div className="mb-5">
              <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                Set a new password
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Enter your verification token and choose a strong password for your ZKC INDIA HRMS account.
              </p>
            </div>

            {resetComplete ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Password updated successfully.</div>
                    <p className="mt-1 text-emerald-700">
                      You can now sign in to ZKC INDIA HRMS using your new password.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setResetComplete(false);
                    setAuthScreen('login');
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
                >
                  Continue to Login
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} noValidate className="space-y-4">
                {resetSubmitError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{resetSubmitError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reset-token"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Reset Token
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    value={resetToken}
                    onChange={(e) => {
                      setResetToken(e.target.value);
                      if (resetSubmitError) setResetSubmitError('');
                    }}
                    placeholder="Paste verification token"
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-reset-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="new-reset-password"
                      type={showNewResetPass ? 'text' : 'password'}
                      value={newResetPassword}
                      onChange={(e) => {
                        setNewResetPassword(e.target.value);
                        if (resetSubmitError) setResetSubmitError('');
                      }}
                      placeholder="Min 8 chars, mixed case & number"
                      className="w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewResetPass((prev) => !prev)}
                      aria-label={showNewResetPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showNewResetPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-reset-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="confirm-reset-password"
                      type={showNewResetPass ? 'text' : 'password'}
                      value={confirmResetPassword}
                      onChange={(e) => {
                        setConfirmResetPassword(e.target.value);
                        if (resetSubmitError) setResetSubmitError('');
                      }}
                      placeholder="Re-enter new password"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Reset Password</span>
                </button>
              </form>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => setAuthScreen('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="py-4 px-6 text-center text-[11px] text-slate-400">
        ZKC India Enterprise HRMS · Lightcircle Jaidev Vihar · Lightcircle Bapuji Nagar · Zumia Homes Bapuji Nagar
      </footer>
    </div>
  );
};
