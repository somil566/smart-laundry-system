import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import { Search, Bell, Star, BadgeCheck, Hourglass, WashingMachine, Shirt, Sparkles, Layers } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CustomerDashboard() {
  const { customer, providers, customerOrders, setSelectedProvider, setBookingDraft } = useLoop();
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotif, setShowNotif] = useState(false);
  const navigate = useNavigate();

  const ongoingOrder = customerOrders.find(
    (o) => o.status !== 'Delivered' && o.status !== 'Rejected'
  );

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      navigate('/providers');
      return;
    }
    if (/^#?(LL-[A-Z0-9]{6,12}|\d{4,6})$/i.test(q)) {
      navigate(`/track/${q.replace(/^#/, '').toUpperCase()}`);
      return;
    }
    navigate(`/providers?search=${encodeURIComponent(q)}`);
  };

  const quickCategories = [
    { label: 'Wash', cat: 'Laundry', icon: WashingMachine },
    { label: 'Dry Clean', cat: 'Dry Clean', icon: Sparkles },
    { label: 'Ironing', cat: 'Ironing', icon: Shirt },
    { label: 'Combo', cat: 'Combo', icon: Layers }
  ];

  const handleBookNow = () => {
    const first = providers[0];
    if (first) {
      setSelectedProvider(first);
      setBookingDraft((prev) => ({
        ...prev,
        provider_id: first.id,
        provider_name: first.name
      }));
    }
    navigate('/book');
  };

  return (
    <CustomerShell>
      <div className="space-y-6 fade-in">
        {/* Greeting + Notification Bell */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Hello {customer?.name ? customer.name.split(' ')[0] : 'John'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Good Clothes, Good Vibes.</p>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotif(!showNotif)}
              className="w-10 h-10 rounded-full bg-white border border-[#008080]/20 flex items-center justify-center text-slate-700 hover:bg-[#E6F3F2] transition-colors relative"
            >
              <Bell className="w-5 h-5" />
              {ongoingOrder && (
                <span className="w-2.5 h-2.5 rounded-full bg-[#D0342C] absolute top-1.5 right-2 border border-white"></span>
              )}
            </button>
            {showNotif && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-[#008080]/20 shadow-xl p-4 z-50">
                <p className="text-xs font-bold text-[#008080] uppercase mb-2">Updates</p>
                {ongoingOrder ? (
                  <div className="text-xs text-slate-700 space-y-1">
                    <p className="font-semibold">
                      Order #{ongoingOrder.id} is currently &ldquo;{ongoingOrder.status}&rdquo;
                    </p>
                    <p className="text-slate-500">{ongoingOrder.expected_delivery}</p>
                    <Link
                      to={`/track/${ongoingOrder.id}`}
                      onClick={() => setShowNotif(false)}
                      className="text-[#008080] font-semibold inline-block mt-1 hover:underline"
                    >
                      Track Live →
                    </Link>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No active notifications right now.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Search Bar (Area, Service, or Order ID) */}
        <form onSubmit={handleSearch} className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by area, service, or Order Id (e.g. #12345)"
            className="w-full bg-white border border-[#008080]/25 rounded-2xl py-3.5 pl-11 pr-24 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#008080] shadow-xs"
          />
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-1.5 rounded-xl bg-[#008080] text-white text-xs font-semibold hover:bg-[#006666]"
          >
            Search
          </button>
        </form>

        {/* Hero Card matching "Schedule your Laundry & ironing in minutes." */}
        <div className="loop-soft-card p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="max-w-md space-y-3 text-center sm:text-left">
            <span className="inline-block px-3 py-1 rounded-full bg-white/80 text-[#008080] text-[11px] font-semibold border border-[#008080]/15">
              Fresh Clothes, Happier days.
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">
              Schedule your Laundry &amp; ironing in minutes.
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Doorstep pickup, transparent per-item pricing, and live 7-stage garment tracking.
            </p>
            <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-3">
              <button
                type="button"
                onClick={handleBookNow}
                className="loop-btn-primary px-6 py-2.5 text-sm"
              >
                Book now
              </button>
              {!customer && (
                <Link
                  to="/login"
                  className="px-5 py-2.5 rounded-xl bg-white border border-[#008080]/25 text-[#008080] text-sm font-semibold hover:bg-[#F8F9FA]"
                >
                  Login / Sign up
                </Link>
              )}
            </div>
          </div>

          <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl bg-white/80 border border-[#008080]/15 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 120 120" className="w-28 h-28" fill="none">
              <rect x="20" y="54" width="80" height="44" rx="10" fill="#40E0D0" fillOpacity="0.25" stroke="#008080" strokeWidth="3.5" />
              <rect x="30" y="34" width="60" height="22" rx="6" fill="#FFFFFF" stroke="#008080" strokeWidth="3" />
              <rect x="38" y="20" width="44" height="16" rx="5" fill="#E8F3F2" stroke="#008080" strokeWidth="3" />
              <line x1="34" y1="68" x2="86" y2="68" stroke="#008080" strokeWidth="3" strokeLinecap="round" />
              <line x1="34" y1="80" x2="86" y2="80" stroke="#008080" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Quick Book / Browse by Category */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-slate-900 font-heading">Quick Book</h3>
            <Link to="/providers" className="text-xs font-semibold text-[#008080] hover:underline">
              Browse all
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-3">
            {quickCategories.map((c) => {
              const Icon = c.icon;
              return (
                <Link
                  key={c.label}
                  to={`/providers?category=${encodeURIComponent(c.cat)}`}
                  className="bg-white border border-[#008080]/20 hover:border-[#008080] rounded-2xl p-3 sm:p-4 flex flex-col items-center gap-2 shadow-xs transition-all group"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#E8F3F2] group-hover:bg-[#008080] text-[#008080] group-hover:text-white flex items-center justify-center transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-800">{c.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Ongoing Order Card */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-slate-900 font-heading">Ongoing Order</h3>
            <Link to="/bookings" className="text-xs font-semibold text-[#008080] hover:underline">
              View all
            </Link>
          </div>

          {ongoingOrder ? (
            <Link
              to={`/track/${ongoingOrder.id}`}
              className="loop-soft-card p-4 sm:p-5 flex items-center justify-between gap-4 hover:border-[#008080] transition-all block"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-white border border-[#008080]/20 text-[#008080] flex items-center justify-center shrink-0">
                  <Hourglass className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-sm">Order Id #{ongoingOrder.id}</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {ongoingOrder.expected_delivery || `${ongoingOrder.provider_name} • ${ongoingOrder.items_count} items`}
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#008080]/30 text-[#008080] text-xs font-semibold shrink-0">
                {ongoingOrder.status}
              </span>
            </Link>
          ) : (
            <div className="loop-card p-5 text-center text-sm text-slate-500">
              No active laundry orders. Tap &ldquo;Book now&rdquo; to schedule a pickup.
            </div>
          )}
        </div>

        {/* Popular near by */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-slate-900 font-heading">Popular near by</h3>
            <Link to="/providers" className="text-xs font-semibold text-[#008080] hover:underline">
              See all
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {providers.slice(0, 4).map((p) => (
              <Link
                key={p.id}
                to={`/providers/${p.id}`}
                className="loop-soft-card p-4 flex items-center gap-4 hover:border-[#008080] transition-all bg-white"
              >
                <div className="w-20 h-20 rounded-xl bg-[#E8F3F2] border border-[#008080]/20 flex flex-col items-center justify-center text-[#008080] shrink-0">
                  <WashingMachine className="w-7 h-7 mb-1" />
                  <span className="text-[10px] font-bold">{p.distance_km} km</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 text-sm truncate">{p.name}</h4>
                    {p.verified === 1 && <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-600 mt-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-semibold">{p.rating}</span>
                    <span className="text-slate-400">({p.reviews_count}+ Reviews)</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-xs">
                    <span className="font-bold text-[#008080]">From ₹{p.price_per_kg} / Kg</span>
                    <span className="text-slate-500">{p.badge_text}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}
