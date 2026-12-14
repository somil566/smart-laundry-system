import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import { MapPin, CreditCard, Crown, History, HelpCircle, Settings, ChevronRight, ArrowLeft, CheckCircle2, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';

export function UserProfile() {
  const { customer, addresses, customerLogout } = useLoop();
  const navigate = useNavigate();

  const rows = [
    { label: 'My address', sub: addresses[0]?.full_address || 'Add pickup address', icon: MapPin, to: '/book' },
    { label: 'Payment', sub: `Wallet Balance: ₹${customer?.wallet_balance ?? 1250}`, icon: CreditCard, to: '/book/payment' },
    { label: 'Subscriptions', sub: `Current Plan: ${customer?.subscription_plan || 'Pro'}`, icon: Crown, to: '/subscriptions' },
    { label: 'Order History', sub: 'Ongoing & past laundry orders', icon: History, to: '/bookings' },
    { label: 'Help & Support', sub: 'Chat directly with your provider', icon: HelpCircle, to: '/chat' }
  ];

  return (
    <CustomerShell>
      <div className="max-w-lg mx-auto space-y-5 fade-in">
        <div className="loop-card overflow-hidden">
          <div className="bg-[#E8F3F2] pt-8 pb-6 px-6 text-center border-b border-[#008080]/15">
            <div className="w-24 h-24 rounded-full bg-white border-4 border-[#008080]/20 mx-auto mb-3 flex items-center justify-center text-3xl font-bold text-[#008080]">
              {(customer?.name || 'John Michael').charAt(0)}
            </div>
            <h1 className="text-xl font-bold text-slate-900">{customer?.name || 'John Michael'}</h1>
            <p className="text-xs text-slate-600 mt-0.5">{customer?.email || 'johnmichael@gmail.com'}</p>
            <p className="text-xs text-slate-500">{customer?.phone || '+91 808080 9999'}</p>
            {!customer && (
              <div className="mt-3 flex justify-center gap-2">
                <Link to="/login" className="px-4 py-1.5 rounded-xl bg-[#008080] text-white text-xs font-semibold">
                  Login
                </Link>
                <Link to="/signup" className="px-4 py-1.5 rounded-xl bg-white border border-[#008080]/30 text-[#008080] text-xs font-semibold">
                  Sign up
                </Link>
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {rows.map((r) => {
              const Icon = r.icon;
              return (
                <Link
                  key={r.label}
                  to={r.to}
                  className="px-6 py-4 flex items-center justify-between hover:bg-[#F8F9FA] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <Icon className="w-5 h-5 text-slate-600" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.label}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[230px]">{r.sub}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
              );
            })}
            {customer && (
              <button
                type="button"
                onClick={() => {
                  customerLogout();
                  navigate('/login');
                }}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-rose-50 text-[#D0342C] transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <LogOut className="w-5 h-5" />
                  <span className="text-sm font-semibold">Log out</span>
                </div>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}

export function Subscriptions() {
  const { customer, subscribePlan } = useLoop();
  const [selected, setSelected] = useState(customer?.subscription_plan && customer.subscription_plan !== 'None' ? customer.subscription_plan : 'Pro');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const plans = [
    { name: 'Basic', kg: 'upto 5 kg / month', price: 499, popular: false },
    { name: 'Pro', kg: 'upto 10 kg / month', price: 699, popular: true },
    { name: 'Premium', kg: 'upto 20 kg / month', price: 999, popular: false }
  ];

  const handleSubscribe = async () => {
    setSubmitting(true);
    try {
      await subscribePlan(selected);
      navigate('/profile');
    } catch (err) {
      toast.error(err.message);
      if (err.message.toLowerCase().includes('login')) navigate('/login');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomerShell>
      <div className="max-w-lg mx-auto space-y-5 fade-in">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Choose your plan</h1>
            <p className="text-xs text-slate-500">Save more with our monthly plan</p>
          </div>
        </div>

        <div className="loop-card p-6 space-y-4">
          {plans.map((p) => {
            const active = selected === p.name;
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => setSelected(p.name)}
                className={`w-full text-left p-5 rounded-2xl border-2 relative transition-all flex items-center justify-between ${
                  active ? 'border-[#008080] bg-[#E8F3F2]/50 shadow-sm' : 'border-slate-200 bg-white'
                }`}
              >
                {p.popular && (
                  <span className="absolute -top-3 right-4 px-3 py-0.5 rounded-full bg-[#008080] text-white text-[10px] font-bold">
                    Most Popular
                  </span>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900 font-heading">{p.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">{p.kg}</p>
                  <p className="text-base font-bold text-slate-900 mt-1">₹{p.price} / month</p>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    active ? 'border-[#008080]' : 'border-slate-300'
                  }`}
                >
                  {active && <span className="w-2.5 h-2.5 rounded-full bg-[#008080]"></span>}
                </div>
              </button>
            );
          })}

          <div className="pt-2 space-y-1.5">
            <h4 className="text-sm font-bold text-slate-900">What&apos;s Included ?</h4>
            {['Free pickup & delivery', 'Priority processing', 'Exclusive discounts'].map((item) => (
              <div key={item} className="flex items-center gap-2 text-xs text-slate-600">
                <CheckCircle2 className="w-4 h-4 text-[#008080]" />
                {item}
              </div>
            ))}
          </div>

          <button type="button" disabled={submitting} onClick={handleSubscribe} className="loop-btn-primary w-full py-3.5 text-sm">
            {submitting ? 'Activating Plan...' : 'Subscribe Now'}
          </button>
          <p className="text-center text-xs text-slate-500">Cancel anytime</p>
        </div>
      </div>
    </CustomerShell>
  );
}
