import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import LoopLogo from './LoopLogo';
import { Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';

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

  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-8 shadow-lg fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Create your Account</h1>
          <p className="text-xs text-slate-500 mt-1">Get Started with Laundry loop</p>
        </div>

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

  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-8 shadow-lg fade-in">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Welcome Back</h1>
          <p className="text-xs text-slate-500 mt-1">Get Started with Laundry loop</p>
        </div>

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
