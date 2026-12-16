import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import { ArrowLeft, CheckCircle2, Star, Lock } from 'lucide-react';
import toast from 'react-hot-toast';

const STAGES = [
  'Order Confirm',
  'Pickup Schedule',
  'Pick up',
  'In process',
  'Ready',
  'Out for Delivery',
  'Delivered'
];

export function LiveTracking() {
  const { id } = useParams();
  const { API_BASE_URL, socket, getCustomerHeaders } = useLoop();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [verifyPhone, setVerifyPhone] = useState('');
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const navigate = useNavigate();

  const fetchOrder = useCallback(async (phoneOverride = '') => {
    setLoading(true);
    try {
      const qs = phoneOverride ? `?phone=${encodeURIComponent(phoneOverride)}` : '';
      const res = await fetch(`${API_BASE_URL}/api/public/orders/track/${encodeURIComponent(id)}${qs}`, {
        headers: getCustomerHeaders()
      });
      if (res.status === 403) {
        setAccessDenied(true);
        setData(null);
      } else if (res.status === 429) {
        const err = await res.json();
        toast.error(err.message || 'Too many lookup attempts');
      } else if (res.ok) {
        const json = await res.json();
        setAccessDenied(false);
        setData(json);
      } else {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, id, getCustomerHeaders]);

  useEffect(() => {
    fetchOrder();
    if (!socket) {
      const interval = setInterval(() => {
        if (document.visibilityState === 'visible') fetchOrder(verifyPhone);
      }, 15000);
      return () => clearInterval(interval);
    }
    const onUpdate = (ev) => {
      if (String(ev.order_id).toUpperCase() === String(id).replace(/^#/, '').toUpperCase()) {
        fetchOrder(verifyPhone);
      }
    };
    socket.on('status_update', onUpdate);
    return () => socket.off('status_update', onUpdate);
  }, [id, socket, fetchOrder, verifyPhone]);

  const handlePhoneVerify = (e) => {
    e.preventDefault();
    if (!verifyPhone.trim()) return;
    fetchOrder(verifyPhone.trim());
  };

  const submitRating = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api/public/orders/${data.order.id}/rate`, {
      method: 'POST',
      headers: getCustomerHeaders(),
      body: JSON.stringify({ rating, review_text: review })
    });
    if (res.ok) {
      toast.success('Thank you for your review!');
      fetchOrder(verifyPhone);
    } else {
      toast.error('Only the order owner can submit a review');
    }
  };

  if (loading) {
    return (
      <CustomerShell>
        <div className="py-20 text-center text-sm text-slate-500">Verifying session &amp; order...</div>
      </CustomerShell>
    );
  }

  if (accessDenied) {
    return (
      <CustomerShell>
        <div className="max-w-md mx-auto loop-card p-7 text-center space-y-4 fade-in">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-[#D0342C] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Session Verification Required</h2>
          <p className="text-xs text-slate-500">
            Order #{id} belongs to another session. Enter the registered phone number used for this order to verify ownership.
          </p>
          <form onSubmit={handlePhoneVerify} className="space-y-3">
            <input
              required
              type="tel"
              value={verifyPhone}
              onChange={(e) => setVerifyPhone(e.target.value)}
              placeholder="Enter registered phone number"
              className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#008080]"
            />
            <button type="submit" className="loop-btn-primary w-full py-2.5 text-xs">
              Verify &amp; View Order
            </button>
          </form>
          <Link to="/" className="block text-xs font-semibold text-slate-500 hover:text-[#008080]">
            ← Back to Home
          </Link>
        </div>
      </CustomerShell>
    );
  }

  if (!data?.order) {
    return (
      <CustomerShell>
        <div className="max-w-md mx-auto loop-card p-8 text-center">
          <p className="text-sm text-slate-600 mb-4">Order #{id} not found in your session.</p>
          <Link to="/" className="loop-btn-primary px-6 py-2.5 text-sm inline-block">
            Back Home
          </Link>
        </div>
      </CustomerShell>
    );
  }

  const { order } = data;
  const activeIdx = Math.max(0, STAGES.indexOf(order.status));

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
            <h1 className="text-xl font-bold text-slate-900">Order Id #{order.id}</h1>
            <p className="text-xs text-slate-500">
              Placed on {new Date(order.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </div>
        </div>

        <div className="loop-card p-6 space-y-6">
          <div className="space-y-0">
            {STAGES.map((stage, idx) => {
              const reached = idx <= activeIdx;
              const isCurrent = idx === activeIdx;
              const isLast = idx === STAGES.length - 1;
              return (
                <div key={stage} className="flex items-start gap-4">
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                        reached
                          ? 'bg-[#008080] border-[#008080] text-white'
                          : 'bg-white border-slate-300'
                      } ${isCurrent ? 'ring-4 ring-[#40E0D0]/30' : ''}`}
                    >
                      {reached && <span className="w-2 h-2 rounded-full bg-white"></span>}
                    </div>
                    {!isLast && (
                      <div className={`w-0.5 h-8 ${idx < activeIdx ? 'bg-[#008080]' : 'bg-slate-200'}`} />
                    )}
                  </div>
                  <div className="pt-0.5">
                    <p className={`text-sm font-semibold ${reached ? 'text-slate-900' : 'text-slate-400'}`}>
                      {stage === 'Ready' ? 'Current Status: Ready' : stage}
                    </p>
                    {isCurrent && (
                      <p className="text-[11px] text-[#008080] font-semibold">Live Stage</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="loop-soft-card p-4">
            <p className="text-sm font-bold text-slate-900">Expected Delivery</p>
            <p className="text-xs text-slate-600 mt-1">
              {order.expected_delivery || 'Your clothes are in process & expected within 48 hours.'}
            </p>
            <div className="mt-3 pt-3 border-t border-[#008080]/15 text-xs text-slate-600 flex justify-between">
              <span>{order.provider_name} • {order.items_count} clothes</span>
              <span className="font-bold text-[#008080]">₹{order.total_amount} ({order.payment_status})</span>
            </div>
          </div>

          {order.status === 'Delivered' && !order.rating && (
            <form onSubmit={submitRating} className="border border-slate-200 rounded-2xl p-4 space-y-3">
              <p className="text-sm font-bold text-slate-900">Rate your experience</p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)}>
                    <Star className={`w-5 h-5 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={review}
                onChange={(e) => setReview(e.target.value)}
                placeholder="Share quick feedback..."
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
              <button type="submit" className="loop-btn-primary px-4 py-2 text-xs">
                Submit Review
              </button>
            </form>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}

export function OrderHistory() {
  const { customerOrders, setBookingDraft } = useLoop();
  const [tab, setTab] = useState('Ongoing');
  const navigate = useNavigate();

  const ongoing = customerOrders.filter((o) => o.status !== 'Delivered' && o.status !== 'Rejected');
  const completed = customerOrders.filter((o) => o.status === 'Delivered' || o.status === 'Rejected');
  const list = tab === 'Ongoing' ? ongoing : completed;

  const handleReorder = (e, order) => {
    e.preventDefault();
    e.stopPropagation();
    setBookingDraft((prev) => ({
      ...prev,
      provider_id: order.provider_id || 1,
      provider_name: order.provider_name || 'Quick Wash Laundry',
      items: order.items && order.items.length > 0 ? order.items : prev.items,
      address: order.address || prev.address
    }));
    toast.success(`Loaded items from #${order.id}`);
    navigate('/book');
  };

  return (
    <CustomerShell>
      <div className="max-w-xl mx-auto space-y-5 fade-in">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-xl font-bold text-slate-900">Order History</h1>
        </div>

        <div className="grid grid-cols-2 border-b border-slate-200">
          {['Ongoing', 'Completed'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`py-3 text-sm font-semibold border-b-2 transition-colors ${
                tab === t ? 'border-[#008080] text-[#008080]' : 'border-transparent text-slate-500'
              }`}
            >
              {t} ({t === 'Ongoing' ? ongoing.length : completed.length})
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {list.map((order) => (
            <Link
              key={order.id}
              to={`/track/${order.id}`}
              className="loop-card p-4 flex items-center justify-between gap-4 hover:border-[#008080] transition-all block"
            >
              <div>
                <p className="font-bold text-slate-900 text-sm">Order Id #{order.id}</p>
                <p className="text-xs text-slate-500 mt-1">{order.service_summary}</p>
                <p className="text-xs text-slate-500">
                  {order.items_count} clothes • ₹{order.total_amount}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008080]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {order.status}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleReorder(e, order)}
                  className="px-4 py-1.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold"
                >
                  reorder
                </button>
              </div>
            </Link>
          ))}
          {list.length === 0 && (
            <div className="loop-card p-8 text-center text-sm text-slate-500">
              No {tab.toLowerCase()} orders in your session yet.
            </div>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}
