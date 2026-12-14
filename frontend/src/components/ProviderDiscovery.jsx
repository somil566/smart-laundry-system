import React, { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import { ArrowLeft, Search, Star, BadgeCheck, ShieldCheck, Clock, Leaf, WashingMachine } from 'lucide-react';

export function ProviderList() {
  const { providers, fetchProviders } = useLoop();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const activeCat = searchParams.get('category') || 'Laundry';

  useEffect(() => {
    fetchProviders(search, activeCat === 'All' ? '' : activeCat);
  }, [search, activeCat, fetchProviders]);

  const tabs = ['Laundry', 'Dry Clean', 'Ironing', 'Combo'];

  return (
    <CustomerShell>
      <div className="space-y-5 fade-in">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-[#E6F3F2]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by area, service"
              className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-[#008080]"
            />
          </div>
        </div>

        {/* Category Tabs matching screenshot */}
        <div className="flex gap-6 border-b border-slate-200 px-1 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeCat === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setSearchParams({ ...(search ? { search } : {}), category: tab })}
                className={`pb-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-[#008080] text-[#008080]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {providers.map((p) => (
            <Link
              key={p.id}
              to={`/providers/${p.id}`}
              className="loop-soft-card p-4 flex items-center gap-4 bg-white hover:border-[#008080] transition-all"
            >
              <div className="w-20 h-20 rounded-xl bg-[#E8F3F2] border border-[#008080]/20 flex flex-col items-center justify-center text-[#008080] shrink-0">
                <WashingMachine className="w-7 h-7" />
                <span className="text-[10px] font-bold mt-1">{p.distance_km} km</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 truncate">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">{p.name}</h3>
                    {p.verified === 1 && <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />}
                  </div>
                  <span className="text-xs text-slate-500 shrink-0">{p.distance_km} km</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-0.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-semibold">{p.rating}</span>
                  <span className="text-slate-400">({p.reviews_count}+ Reviews)</span>
                  <span className="text-slate-400">• {p.area}</span>
                </div>
                <div className="flex items-center justify-between mt-2 text-xs">
                  <span className="font-bold text-[#008080]">From ₹{p.price_per_kg} / Kg</span>
                  <span className="text-slate-500">{p.badge_text}</span>
                </div>
              </div>
            </Link>
          ))}
          {providers.length === 0 && (
            <div className="loop-card p-8 text-center text-sm text-slate-500">
              No laundry providers match your search.
            </div>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}

export function ProviderDetails() {
  const { id } = useParams();
  const { API_BASE_URL, setSelectedProvider, setBookingDraft } = useLoop();
  const [provider, setProvider] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/public/providers/${id}`);
        if (res.ok) {
          const data = await res.json();
          setProvider(data);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [API_BASE_URL, id]);

  const handleBookNow = () => {
    if (!provider) return;
    setSelectedProvider(provider);
    const initialItems = (provider.pricing || []).slice(0, 3).map((item) => ({
      name: item.name,
      service: item.service || 'Wash & Iron',
      qty: 1,
      price: item.price
    }));
    setBookingDraft((prev) => ({
      ...prev,
      provider_id: provider.id,
      provider_name: provider.name,
      items: initialItems.length > 0 ? initialItems : prev.items
    }));
    navigate('/book');
  };

  if (loading) {
    return (
      <CustomerShell>
        <div className="py-20 text-center text-sm text-slate-500">Loading provider details...</div>
      </CustomerShell>
    );
  }

  if (!provider) {
    return (
      <CustomerShell>
        <div className="loop-card p-8 text-center">
          <p className="text-sm text-slate-500 mb-4">Provider not found.</p>
          <Link to="/providers" className="text-[#008080] font-semibold text-sm">
            Back to Providers
          </Link>
        </div>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <div className="max-w-2xl mx-auto space-y-5 fade-in">
        {/* Banner */}
        <div className="relative h-44 sm:h-52 rounded-3xl bg-gradient-to-br from-[#008080] to-[#40E0D0] p-5 flex flex-col justify-between text-white overflow-hidden shadow-md">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-white/90 text-[#008080] flex items-center justify-center shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-xs uppercase tracking-widest font-semibold text-white/80">
              Verified Laundry Partner
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold mt-0.5">{provider.name}</h2>
          </div>
        </div>

        {/* Details Card */}
        <div className="loop-card p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h1 className="text-xl font-bold text-slate-900">{provider.name}</h1>
                <BadgeCheck className="w-5 h-5 text-sky-500" />
              </div>
              <span className="text-xs font-semibold text-slate-500">{provider.distance_km} km</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span className="font-semibold">{provider.rating}</span>
              <span>({provider.reviews_count}+ Reviews)</span>
              <span>• {provider.area}</span>
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              {(provider.categories || []).map((cat) => (
                <span
                  key={cat}
                  className="px-3 py-1 rounded-lg border border-[#008080]/30 bg-[#E8F3F2] text-[#008080] text-xs font-semibold"
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>

          {/* Pricing Table */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-bold text-slate-900 font-heading">Pricing</h3>
              <span className="text-xs text-[#008080] font-semibold">Per item rate</span>
            </div>
            <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {(provider.pricing || []).map((item) => (
                <div key={item.name} className="px-4 py-3 flex items-center justify-between text-sm bg-white">
                  <div>
                    <span className="font-semibold text-slate-800">{item.name}</span>
                    <span className="text-xs text-slate-400 ml-2">({item.service})</span>
                  </div>
                  <span className="font-bold text-slate-900">₹{item.price}/-</span>
                </div>
              ))}
            </div>
          </div>

          {/* Why choose us */}
          <div>
            <h3 className="font-bold text-slate-900 font-heading mb-2">Why choose us ?</h3>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Quality Check', icon: ShieldCheck },
                { label: 'On time delivery', icon: Clock },
                { label: 'Eco friendly product', icon: Leaf }
              ].map((b) => {
                const Icon = b.icon;
                return (
                  <div
                    key={b.label}
                    className="border border-[#008080]/20 bg-[#F8F9FA] rounded-xl p-3 text-center flex flex-col items-center gap-1.5"
                  >
                    <Icon className="w-5 h-5 text-[#008080]" />
                    <span className="text-[11px] font-semibold text-slate-700 leading-tight">{b.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={handleBookNow} className="loop-btn-primary w-full py-3.5 text-sm">
            Book now
          </button>
        </div>
      </div>
    </CustomerShell>
  );
}
