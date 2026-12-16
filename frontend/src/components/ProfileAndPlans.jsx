import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import LoopLogo from './LoopLogo';
import { MapPin, CreditCard, Crown, History, HelpCircle, ChevronRight, ArrowLeft, CheckCircle2, LogOut, Pencil, User, Phone } from 'lucide-react';
import toast from 'react-hot-toast';

export function CompleteProfile() {
  const { customer, addresses, updateCustomerProfile } = useLoop();
  const navigate = useNavigate();
  const [name, setName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [label, setLabel] = useState(addresses[0]?.label || 'Home');
  const [address, setAddress] = useState(addresses[0]?.full_address || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    if (!address.trim()) {
      toast.error('Please enter your pickup & delivery address');
      return;
    }
    setSaving(true);
    try {
      await updateCustomerProfile({ name: name.trim(), phone: phone.trim(), label, address: address.trim() });
      navigate('/');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-7 sm:p-8 shadow-lg fade-in space-y-5">
        <div className="text-center space-y-1.5">
          <div className="flex justify-center mb-2">
            <LoopLogo size="sm" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Complete Your Details</h1>
          <p className="text-xs text-slate-500">
            Add your mobile number and pickup address for doorstep laundry service &amp; order updates
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
              />
            </div>
          </div>

          {customer?.email && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                disabled
                type="email"
                value={customer.email}
                className="w-full border border-slate-200 bg-slate-50 text-slate-500 rounded-xl px-4 py-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Address Type</label>
            <div className="grid grid-cols-4 gap-2">
              {['Home', 'Hostel', 'Office', 'Other'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setLabel(tag)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    label === tag
                      ? 'bg-[#E8F3F2] border-[#008080] text-[#008080]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Pickup &amp; Delivery Address</label>
            <textarea
              required
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Flat / House No., Building, Street, Area, Pincode"
              className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
            />
          </div>

          <button type="submit" disabled={saving} className="loop-btn-primary w-full py-3.5 text-sm">
            {saving ? 'Saving Details...' : 'Save & Continue'}
          </button>
        </form>

        <div className="text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-slate-600">
            Skip for now →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function UserProfile() {
  const { customer, addresses, customerLogout, updateCustomerProfile } = useLoop();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(customer?.name || '');
  const [editPhone, setEditPhone] = useState(customer?.phone || '');
  const [editLabel, setEditLabel] = useState(addresses[0]?.label || 'Home');
  const [editAddress, setEditAddress] = useState(addresses[0]?.full_address || '');
  const [saving, setSaving] = useState(false);

  const openEditor = () => {
    setEditName(customer?.name || '');
    setEditPhone(customer?.phone || '');
    setEditLabel(addresses[0]?.label || 'Home');
    setEditAddress(addresses[0]?.full_address || '');
    setEditing(true);
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateCustomerProfile({
        name: editName.trim(),
        phone: editPhone.trim(),
        label: editLabel,
        address: editAddress.trim()
      });
      setEditing(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const rows = [
    { label: 'My address', sub: addresses[0]?.full_address || 'Add pickup address', icon: MapPin, to: '/complete-profile' },
    { label: 'Payment', sub: `Wallet Balance: ₹${customer?.wallet_balance ?? 1250}`, icon: CreditCard, to: '/book/payment' },
    { label: 'Subscriptions', sub: `Current Plan: ${customer?.subscription_plan || 'Pro'}`, icon: Crown, to: '/subscriptions' },
    { label: 'Order History', sub: 'Ongoing & past laundry orders', icon: History, to: '/bookings' },
    { label: 'Help & Support', sub: 'Chat directly with your provider', icon: HelpCircle, to: '/chat' }
  ];

  return (
    <CustomerShell>
      <div className="max-w-lg mx-auto space-y-5 fade-in">
        <div className="loop-card overflow-hidden">
          <div className="bg-[#E8F3F2] pt-8 pb-6 px-6 text-center border-b border-[#008080]/15 relative">
            {customer && (
              <button
                type="button"
                onClick={() => (editing ? setEditing(false) : openEditor())}
                className="absolute right-4 top-4 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#008080]/25 text-xs font-semibold text-[#008080] hover:bg-[#F8F9FA]"
              >
                <Pencil className="w-3.5 h-3.5" />
                {editing ? 'Close' : 'Edit Details'}
              </button>
            )}
            <div className="w-24 h-24 rounded-full bg-white border-4 border-[#008080]/20 mx-auto mb-3 flex items-center justify-center text-3xl font-bold text-[#008080]">
              {(customer?.name || 'John Michael').charAt(0)}
            </div>
            <h1 className="text-xl font-bold text-slate-900">{customer?.name || 'Guest User'}</h1>
            <p className="text-xs text-slate-600 mt-0.5">{customer?.email || 'Sign in to sync orders & wallet'}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {customer?.phone ? customer.phone : customer ? 'Mobile number not added yet' : ''}
            </p>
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

          {editing && customer && (
            <form onSubmit={handleSaveDetails} className="p-6 bg-[#F8F9FA] border-b border-slate-200 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Edit Personal Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  type="text"
                  placeholder="Full Name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  type="tel"
                  placeholder="Mobile Number (+91)"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex gap-2">
                {['Home', 'Hostel', 'Office', 'Other'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setEditLabel(tag)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      editLabel === tag
                        ? 'bg-[#E8F3F2] border-[#008080] text-[#008080]'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                placeholder="Pickup & Delivery Address"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button type="submit" disabled={saving} className="loop-btn-primary px-6 py-2.5 text-xs">
                {saving ? 'Saving...' : 'Save Personal Details'}
              </button>
            </form>
          )}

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
