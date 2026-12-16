import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import LoopLogo from './LoopLogo';
import { Eye, EyeOff, Mail } from 'lucide-react';
import toast from 'react-hot-toast';

function GoogleAuthButton({ onSuccessNavigate }) {
  const { authProviders, googleCustomerLogin } = useLoop();
  const btnRef = useRef(null);

  useEffect(() => {
    const clientId = authProviders?.googleClientId;
    if (!clientId || !btnRef.current) return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          try {
            const user = await googleCustomerLogin(response.credential);
            onSuccessNavigate(user);
          } catch (err) {
            toast.error(err.message);
          }
        }
      });
      btnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: 'continue_with',
        shape: 'pill'
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existingScript) {
      existingScript.addEventListener('load', initGoogle);
      return () => existingScript.removeEventListener('load', initGoogle);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);
  }, [authProviders?.googleClientId, googleCustomerLogin, onSuccessNavigate]);

  if (authProviders?.googleClientId) {
    return <div ref={btnRef} className="w-full flex justify-center min-h-[42px]" />;
  }

  return (
    <button
      type="button"
      onClick={() =>
        toast('Add GOOGLE_CLIENT_ID in backend .env or Cloudflare vars to enable one-tap Google login.')
      }
      className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 transition-colors"
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
        <path fill="#FBBC05" d="M5.3 14.2c-.2-.7-.4-1.5-.4-2.2s.1-1.5.4-2.2V6.7H1.3C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z" />
      </svg>
      Continue with Google
    </button>
  );
}

function EmailOtpForm({ isSignup, onSuccessNavigate }) {
  const { requestEmailOtp, verifyEmailOtp } = useLoop();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('email');
  const [previewCode, setPreviewCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await requestEmailOtp({ email, name });
      setStep('code');
      if (res.devOtpPreview) {
        setPreviewCode(res.devOtpPreview);
        toast.success(`Preview code: ${res.devOtpPreview}`);
      } else {
        setPreviewCode('');
        toast.success(res.message || 'Verification code sent!');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await verifyEmailOtp({ email, code, name, phone });
      onSuccessNavigate(user);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (step === 'email') {
    return (
      <form onSubmit={handleRequest} className="space-y-3">
        {isSignup && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="Full Name (optional)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
            />
            <input
              type="tel"
              placeholder="Mobile Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
            />
          </div>
        )}
        <input
          required
          type="email"
          placeholder="Enter your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
        />
        <button type="submit" disabled={loading} className="loop-btn-primary w-full py-3.5 text-sm flex items-center justify-center gap-2">
          <Mail className="w-4 h-4" />
          {loading ? 'Sending Code...' : 'Send Email Login Code'}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleVerify} className="space-y-3">
      <div className="text-xs text-slate-600 bg-[#E8F3F2] px-3.5 py-2.5 rounded-xl flex items-center justify-between">
        <span>Code sent to <b>{email}</b></span>
        <button
          type="button"
          onClick={() => setStep('email')}
          className="text-[#008080] font-semibold hover:underline"
        >
          Change
        </button>
      </div>
      {previewCode && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-xl">
          Local preview code (no email key yet): <b className="font-mono">{previewCode}</b>
        </div>
      )}
      <input
        required
        type="text"
        inputMode="numeric"
        maxLength={6}
        placeholder="Enter 6-digit code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm tracking-widest text-center font-mono focus:outline-none focus:border-[#008080]"
      />
      <button type="submit" disabled={loading} className="loop-btn-primary w-full py-3.5 text-sm">
        {loading ? 'Verifying...' : 'Verify & Continue'}
      </button>
    </form>
  );
}

export function WelcomeSplash() {
  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-8 text-center shadow-lg fade-in">
        <div className="flex justify-center mb-6">
          <LoopLogo size="lg" />
        </div>

        {/* Clean Laundry SVG Illustration */}
        <div className="w-48 h-48 mx-auto mb-6 rounded-full bg-[#E6F3F2] flex items-center justify-center border border-[#40E0D0]/30">
          <svg viewBox="0 0 120 120" className="w-32 h-32" fill="none">
            <rect x="26" y="20" width="68" height="80" rx="12" fill="#FFFFFF" stroke="#008080" strokeWidth="4" />
            <line x1="26" y1="38" x2="94" y2="38" stroke="#008080" strokeWidth="3" />
            <circle cx="40" cy="29" r="3" fill="#40E0D0" />
            <circle cx="50" cy="29" r="3" fill="#008080" />
            <circle cx="60" cy="68" r="20" fill="#E6F3F2" stroke="#008080" strokeWidth="4" />
            <path d="M44 69C48 63 54 63 60 68C66 73 72 73 76 67" stroke="#40E0D0" strokeWidth="4" strokeLinecap="round" />
            <circle cx="98" cy="24" r="6" fill="#40E0D0" opacity="0.7" />
            <circle cx="18" cy="48" r="4" fill="#40E0D0" opacity="0.6" />
          </svg>
        </div>

        <h1 className="text-2xl font-bold text-[#008080] mb-2">
          Clean Clothes. More Free time.
        </h1>
        <p className="text-sm text-slate-500 mb-8">
          Discover trusted local laundries, schedule doorstep pickup, and track your clothes in real time.
        </p>

        <div className="space-y-3">
          <Link to="/" className="loop-btn-primary w-full py-3.5 block text-sm">
            Explore Services
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/login"
              className="py-3 rounded-xl border border-[#008080]/30 text-[#008080] font-semibold text-sm hover:bg-[#E6F3F2] transition-colors"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="py-3 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors"
            >
              Sign up
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomerSignup() {
  const { customerSignup } = useLoop();
  const navigate = useNavigate();
  const [authTab, setAuthTab] = useState('otp');
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await customerSignup(form);
      navigate('/');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const goAfterAutoAuth = (user) => {
    if (!user?.phone || !String(user.phone).trim()) {
      navigate('/complete-profile');
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-8 shadow-lg fade-in">
        <div className="mb-5">
          <h1 className="text-2xl font-bold text-slate-900">Create your Account</h1>
          <p className="text-xs text-slate-500 mt-1">Sign up instantly with Google or your Email</p>
        </div>

        <GoogleAuthButton onSuccessNavigate={goAfterAutoAuth} />

        <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
          <div className="flex-1 h-px bg-slate-200" />
          <span>or</span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setAuthTab('otp')}
            className={`py-2 rounded-lg transition-colors ${authTab === 'otp' ? 'bg-white text-[#008080] shadow-xs' : 'text-slate-500'}`}
          >
            Email Code
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('password')}
            className={`py-2 rounded-lg transition-colors ${authTab === 'password' ? 'bg-white text-[#008080] shadow-xs' : 'text-slate-500'}`}
          >
            Password
          </button>
        </div>

        {authTab === 'otp' ? (
          <EmailOtpForm isSignup onSuccessNavigate={goAfterAutoAuth} />
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            required
            type="text"
            placeholder="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
          />
          <input
            required
            type="tel"
            placeholder="Number"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
          />
          <input
            required
            type="email"
            placeholder="Email Id"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
          />
          <div className="relative">
            <input
              required
              type={showPw ? 'text' : 'password'}
              placeholder="Password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full border border-slate-300 rounded-xl pl-4 pr-11 py-3 text-sm focus:outline-none focus:border-[#008080]"
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button type="submit" disabled={loading} className="loop-btn-primary w-full py-3.5 text-sm">
            {loading ? 'Creating account...' : 'Sign up'}
          </button>
        </form>
        )}

        <div className="mt-6 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="text-[#008080] font-semibold hover:underline">
            Login
          </Link>
        </div>
        <div className="mt-3 text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-slate-600">
            Continue as Guest →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function CustomerLogin() {
  const { customerLogin } = useLoop();
  const navigate = useNavigate();
  const [authTab, setAuthTab] = useState('otp');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await customerLogin(identifier, password);
      navigate('/');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const goAfterAutoAuth = (user) => {
    if (!user?.phone || !String(user.phone).trim()) {
      navigate('/complete-profile');
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-8 shadow-lg fade-in">
        <div className="mb-5">
          <h1 className="text-2xl font-bold text-slate-900">Welcome Back</h1>
          <p className="text-xs text-slate-500 mt-1">Continue with Google, Email Code, or Password</p>
        </div>

        <GoogleAuthButton onSuccessNavigate={goAfterAutoAuth} />

        <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
          <div className="flex-1 h-px bg-slate-200" />
          <span>or</span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setAuthTab('otp')}
            className={`py-2 rounded-lg transition-colors ${authTab === 'otp' ? 'bg-white text-[#008080] shadow-xs' : 'text-slate-500'}`}
          >
            Email Code
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('password')}
            className={`py-2 rounded-lg transition-colors ${authTab === 'password' ? 'bg-white text-[#008080] shadow-xs' : 'text-slate-500'}`}
          >
            Password
          </button>
        </div>

        {authTab === 'otp' ? (
          <EmailOtpForm isSignup={false} onSuccessNavigate={goAfterAutoAuth} />
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            required
            type="text"
            placeholder="Number / Email Id"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
          />
          <div className="relative">
            <input
              required
              type={showPw ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-slate-300 rounded-xl pl-4 pr-11 py-3 text-sm focus:outline-none focus:border-[#008080]"
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="accent-[#008080] rounded"
              />
              Remember me
            </label>
            <button
              type="button"
              onClick={() => toast('Demo user: johnmichael@gmail.com / john123')}
              className="text-[#008080] font-medium hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <button type="submit" disabled={loading} className="loop-btn-primary w-full py-3.5 text-sm">
            {loading ? 'Signing in...' : 'Login'}
          </button>
        </form>
        )}

        <div className="mt-6 text-center text-xs text-slate-500">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="text-[#008080] font-semibold hover:underline">
            Sign up
          </Link>
        </div>
        <div className="mt-3 text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-slate-600">
            Browse as Guest →
          </Link>
        </div>
      </div>
    </div>
  );
}
