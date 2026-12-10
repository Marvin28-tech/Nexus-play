import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, ArrowLeft } from 'lucide-react';
import { api } from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { User } from '../types';
import { GoogleSignInButton } from '../components/GoogleSignInButton';

export const RegisterPage: React.FC = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locState = location.state as { from?: string; reason?: string } | null;
  const redirectTo = locState?.from || '/';
  const authReason = locState?.reason;

  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  const validateDetails = (): string | null => {
    if (username.trim().length < 3) return 'Gamertag must be at least 3 characters.';
    if (phone.trim() && !/^[+]?[0-9\s-]{7,18}$/.test(phone.trim())) {
      return 'Enter a valid phone number (7–18 digits).';
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return 'Password must be at least 8 characters and include a letter and a number.';
    }
    if (password !== confirmPassword) {
      return 'Passwords do not match.';
    }
    return null;
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const validationErr = validateDetails();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post<{ sent: boolean; message: string; devOtp?: string }>(
        '/auth/send-register-otp',
        { username: username.trim(), email: email.trim() }
      );
      setDevOtpHint(data.devOtp ?? null);
      setStep('otp');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not send verification code';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post<{ token: string; user: User }>('/auth/register', {
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        password,
        otp: otp.trim(),
      });
      login(data.token, data.user);
      navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Verification or registration failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-4xl rounded-2xl border border-[#DCE5F2] bg-white overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2">
        <div className="p-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-1">Join NexusPlay</h1>
          <p className="text-sm text-slate-500 mb-6">
            {step === 'details'
              ? 'Create your verified player account to reserve stations and passes.'
              : `Enter the 6-digit verification code sent to ${email}.`}
          </p>

          {authReason && (
            <div className="mb-4 rounded-xl bg-indigo-500/15 border border-indigo-500/40 px-3 py-2.5 text-xs text-indigo-700">
              {authReason}
            </div>
          )}

          {step === 'details' ? (
            <form onSubmit={handleSendOtp} className="space-y-3.5">
              <div>
                <label className="block text-sm text-slate-700 mb-1">Gamertag / Username</label>
                <input
                  type="text"
                  placeholder="Choose a gamertag"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm text-slate-700 mb-1">Phone (optional)</label>
                  <input
                    type="tel"
                    placeholder="+91 98452 73910"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="8+ chars, letter & number"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 pr-10 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-700 mb-1">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-white transition"
              >
                {loading ? 'Sending Verification Code...' : 'Continue & Verify Email'}
              </button>

              <GoogleSignInButton
                mode="signup"
                onSuccess={(token, loggedUser) => {
                  login(token, loggedUser);
                  navigate('/');
                }}
                onError={(msg) => setError(msg)}
              />
            </form>
          ) : (
            <form onSubmit={handleVerifyAndRegister} className="space-y-4">
              {devOtpHint && (
                <div className="rounded-xl bg-indigo-500/15 border border-indigo-500/30 px-3 py-2.5 text-xs text-indigo-700">
                  <strong>Local Dev OTP Preview (no SMTP configured):</strong>{' '}
                  <span className="font-mono font-bold text-slate-900">{devOtpHint}</span>
                </div>
              )}

              <div>
                <label className="block text-sm text-slate-700 mb-1">6-Digit Email Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-center text-lg font-mono tracking-[0.4em] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-semibold text-white transition"
              >
                <ShieldCheck className="w-4 h-4" />
                {loading ? 'Verifying...' : 'Verify & Create Account'}
              </button>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    setStep('details');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Edit details
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleSendOtp()}
                  className="text-indigo-600 hover:underline disabled:opacity-50"
                >
                  Resend code
                </button>
              </div>
            </form>
          )}

          <p className="mt-5 text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link to="/login" state={locState} className="text-indigo-600 hover:underline">
              Sign in
            </Link>
          </p>
        </div>

        <div className="relative min-h-[260px] md:min-h-full bg-[#F4F7FC]">
          <video
            src="/videos/signup-side.mp4"
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        </div>
      </div>
    </div>
  );
};
