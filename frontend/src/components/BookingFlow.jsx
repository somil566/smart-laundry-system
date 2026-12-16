import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import { ArrowLeft, Plus, Minus, Calendar, Check, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

const CATALOG_CLOTHES = [
  { name: 'Shirts', service: 'Wash & Iron', price: 30 },
  { name: 'Pants', service: 'Wash & Iron', price: 40 },
  { name: 'Dresses', service: 'Dry clean', price: 60 },
  { name: 'Jeans', service: 'Wash & Iron', price: 70 },
  { name: 'T-Shirts', service: 'Wash & Fold', price: 30 },
  { name: 'Jackets', service: 'Dry clean', price: 120 },
  { name: 'Bedsheets', service: 'Wash & Fold', price: 80 },
  { name: 'Suit / Blazer', service: 'Dry clean', price: 150 }
];

const SERVICES_LIST = ['Wash & Iron', 'Wash & Fold', 'Dry clean', 'Ironing'];

function Breadcrumbs({ step }) {
  const steps = ['Service', 'Schedule', 'Address'];
  return (
    <div className="flex items-center justify-between max-w-xs mx-auto mb-6">
      {steps.map((label, i) => {
        const active = i + 1 <= step;
        return (
          <React.Fragment key={label}>
            <div className="flex flex-col items-center">
              <div
                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-[10px] font-bold ${
                  active
                    ? 'bg-[#008080] border-[#008080] text-white'
                    : 'bg-white border-slate-300 text-slate-400'
                }`}
              >
                {i + 1}
              </div>
              <span className={`text-[11px] mt-1 font-semibold ${active ? 'text-[#008080]' : 'text-slate-400'}`}>
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-0.5 mx-2 -mt-4 ${i + 1 < step ? 'bg-[#008080]' : 'bg-slate-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function BookServiceSchedule() {
  const { bookingDraft, setBookingDraft, addresses, addAddress } = useLoop();
  const navigate = useNavigate();
  const [showItemPicker, setShowItemPicker] = useState(false);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState('Hostel');
  const [newAddrText, setNewAddrText] = useState('');
  const [customDate, setCustomDate] = useState('');

  const dates = [
    { label: 'Today', sub: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) },
    {
      label: 'Tomorrow',
      sub: new Date(Date.now() + 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    }
  ];

  const slots = [
    { label: 'Morning', sub: '8 am - 12 pm' },
    { label: 'Afternoon', sub: '12 pm - 4 pm' },
    { label: 'Evening', sub: '4 pm - 8 pm' }
  ];

  const updateItemQty = (index, delta) => {
    setBookingDraft((prev) => {
      const nextItems = prev.items
        .map((item, idx) => (idx === index ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0);
      return { ...prev, items: nextItems };
    });
  };

  const addItem = (cloth, serviceOverride) => {
    const svc = serviceOverride || cloth.service;
    setBookingDraft((prev) => {
      const idx = prev.items.findIndex((i) => i.name === cloth.name && i.service === svc);
      if (idx > -1) {
        const next = [...prev.items];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return { ...prev, items: next };
      }
      return {
        ...prev,
        items: [...prev.items, { name: cloth.name, service: svc, qty: 1, price: cloth.price }]
      };
    });
    toast.success(`Added ${cloth.name}`);
  };

  const total = bookingDraft.items.reduce((sum, i) => sum + i.qty * i.price, 0);

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    if (!newAddrText.trim()) return;
    await addAddress(newAddrLabel, newAddrText);
    setBookingDraft((prev) => ({ ...prev, address: newAddrText.trim() }));
    setNewAddrText('');
    setShowAddressModal(false);
    toast.success('Address updated');
  };

  return (
    <CustomerShell hideBottomNav>
      <div className="max-w-xl mx-auto space-y-5 fade-in pb-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Book laundry service</h1>
            <p className="text-xs text-slate-500">{bookingDraft.provider_name}</p>
          </div>
        </div>

        <div className="loop-card p-5 sm:p-6 space-y-6">
          <Breadcrumbs step={2} />

          {/* Selected Items */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2.5">Selected Items</h3>
            <div className="border border-[#008080]/25 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {bookingDraft.items.map((item, idx) => (
                <div key={`${item.name}-${item.service}`} className="px-4 py-3 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">{item.name}</span>
                    <span className="text-xs text-slate-500 ml-2">{item.service}</span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-0.5">
                      <button type="button" onClick={() => updateItemQty(idx, -1)} className="p-0.5 text-slate-600">
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-bold w-5 text-center">X{item.qty}</span>
                      <button type="button" onClick={() => updateItemQty(idx, 1)} className="p-0.5 text-[#008080]">
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-bold text-slate-900 w-14 text-right">₹{item.qty * item.price}/-</span>
                  </div>
                </div>
              ))}
              {bookingDraft.items.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">No items selected yet.</div>
              )}
              <button
                type="button"
                onClick={() => setShowItemPicker(true)}
                className="w-full px-4 py-3 text-left text-xs font-semibold text-[#008080] hover:bg-[#E8F3F2] transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add more items
              </button>
            </div>
          </div>

          {/* Preferred Schedule */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2.5">Preferred Schedule</h3>
            <div className="grid grid-cols-3 gap-2.5 mb-3">
              {dates.map((d) => {
                const val = `${d.label} (${d.sub})`;
                const active = bookingDraft.schedule_date === val;
                return (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => setBookingDraft((prev) => ({ ...prev, schedule_date: val }))}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      active
                        ? 'border-[#008080] bg-[#E8F3F2] text-[#008080] ring-1 ring-[#008080]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">{d.label}</div>
                    <div className="text-[11px] mt-0.5">{d.sub}</div>
                  </button>
                );
              })}
              <label className="p-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-center cursor-pointer hover:border-[#008080]">
                <div className="text-xs font-bold">Pick a date</div>
                <Calendar className="w-4 h-4 mx-auto mt-1 text-[#008080]" />
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => {
                    setCustomDate(e.target.value);
                    if (e.target.value) {
                      setBookingDraft((prev) => ({ ...prev, schedule_date: e.target.value }));
                    }
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {slots.map((s) => {
                const val = `${s.label} (${s.sub})`;
                const active = bookingDraft.schedule_slot === val;
                return (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setBookingDraft((prev) => ({ ...prev, schedule_slot: val }))}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      active
                        ? 'border-[#008080] bg-[#E8F3F2] text-[#008080] ring-1 ring-[#008080]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">{s.label}</div>
                    <div className="text-[11px] mt-0.5">{s.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pickup & Delivery Address */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Pickup &amp; Delivery Address</h3>
            <div className="border border-[#008080]/25 rounded-2xl p-4 flex items-center justify-between gap-3 bg-[#F8F9FA]">
              <div className="text-xs">
                <p className="font-bold text-slate-900">Home</p>
                <p className="text-slate-500 mt-0.5">{bookingDraft.address || addresses[0]?.full_address}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddressModal(true)}
                className="text-xs font-semibold text-[#008080] hover:underline shrink-0"
              >
                Change
              </button>
            </div>
          </div>

          {/* Footer Total & Continue */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
            <div>
              <span className="text-xs text-slate-500 block">Total</span>
              <span className="text-xl font-bold text-slate-900">Total - ₹{total}</span>
            </div>
            <button
              type="button"
              disabled={bookingDraft.items.length === 0}
              onClick={() => navigate('/book/summary')}
              className="loop-btn-primary px-8 py-3 text-sm"
            >
              Continue
            </button>
          </div>
        </div>
      </div>

      {/* Add Clothes Modal */}
      {showItemPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#008080]/20 w-full max-w-md p-6 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-900">Add Clothes &amp; Service</h3>
              <button
                type="button"
                onClick={() => setShowItemPicker(false)}
                className="text-xs font-semibold text-[#008080]"
              >
                Done
              </button>
            </div>
            <div className="space-y-3">
              {CATALOG_CLOTHES.map((cloth) => (
                <div key={cloth.name} className="border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm text-slate-900">{cloth.name}</p>
                    <p className="text-xs text-[#008080] font-semibold">₹{cloth.price} / piece</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      defaultValue={cloth.service}
                      id={`svc-${cloth.name}`}
                      className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-slate-50"
                    >
                      {SERVICES_LIST.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const sel = document.getElementById(`svc-${cloth.name}`)?.value;
                        addItem(cloth, sel);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#008080] text-white text-xs font-semibold"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Change Address Modal */}
      {showAddressModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#008080]/20 w-full max-w-md p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Select or Add Address</h3>
            <div className="space-y-2">
              {addresses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setBookingDraft((prev) => ({ ...prev, address: a.full_address }));
                    setShowAddressModal(false);
                  }}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-[#008080] text-xs"
                >
                  <p className="font-bold text-slate-900">{a.label}</p>
                  <p className="text-slate-500 mt-0.5">{a.full_address}</p>
                </button>
              ))}
            </div>
            <form onSubmit={handleSaveAddress} className="space-y-2.5 pt-2 border-t border-slate-100">
              <input
                type="text"
                value={newAddrLabel}
                onChange={(e) => setNewAddrLabel(e.target.value)}
                placeholder="Label (e.g. Hostel, Flat)"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
              <textarea
                required
                value={newAddrText}
                onChange={(e) => setNewAddrText(e.target.value)}
                placeholder="Enter full pickup & delivery address"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs h-20"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddressModal(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="flex-1 loop-btn-primary py-2 text-xs">
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </CustomerShell>
  );
}

export function OrderSummaryStep() {
  const { bookingDraft, setBookingDraft, customer } = useLoop();
  const [promo, setPromo] = useState(bookingDraft.discount_code || '');
  const [contactName, setContactName] = useState(bookingDraft.customer_name || customer?.name || '');
  const [contactPhone, setContactPhone] = useState(bookingDraft.phone || customer?.phone || '');
  const [contactEmail, setContactEmail] = useState(bookingDraft.customer_email || customer?.email || '');
  const [contactAddress, setContactAddress] = useState(bookingDraft.address || '');
  const [editingDetails, setEditingDetails] = useState(
    !((bookingDraft.phone || customer?.phone || '').trim()) || !((bookingDraft.address || '').trim())
  );
  const navigate = useNavigate();

  const handleProceed = () => {
    if (!contactName.trim()) {
      setEditingDetails(true);
      toast.error('Please enter your name');
      return;
    }
    if (!contactPhone.trim() || contactPhone.replace(/\D/g, '').length < 10) {
      setEditingDetails(true);
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    if (!contactAddress.trim()) {
      setEditingDetails(true);
      toast.error('Please enter your pickup address');
      return;
    }
    setBookingDraft((prev) => ({
      ...prev,
      customer_name: contactName.trim(),
      phone: contactPhone.trim(),
      customer_email: contactEmail.trim(),
      address: contactAddress.trim()
    }));
    navigate('/book/payment');
  };

  const subtotal = bookingDraft.items.reduce((sum, i) => sum + i.qty * i.price, 0);
  const code = (bookingDraft.discount_code || '').toUpperCase();
  const discount = code === 'LOOP50' || code === 'SAVE50' || code === 'WELCOME50' ? 50 : code === 'LOOP10' ? 10 : 0;
  const grandTotal = Math.max(0, subtotal - discount);

  const applyPromo = () => {
    const clean = promo.trim().toUpperCase();
    if (['LOOP50', 'SAVE50', 'WELCOME50', 'LOOP10'].includes(clean)) {
      setBookingDraft((prev) => ({ ...prev, discount_code: clean }));
      toast.success(`Discount code ${clean} applied!`);
    } else if (!clean) {
      setBookingDraft((prev) => ({ ...prev, discount_code: '' }));
    } else {
      toast.error('Try code LOOP50 (₹50 off) or LOOP10 (₹10 off)');
    }
  };

  return (
    <CustomerShell hideBottomNav>
      <div className="max-w-xl mx-auto space-y-5 fade-in">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Order Summary</h1>
            <p className="text-xs text-slate-500">Check details before proceeding</p>
          </div>
        </div>

        <div className="loop-card p-6 space-y-5">
          <div>
            <div className="flex justify-between text-xs font-bold text-slate-500 uppercase pb-2 border-b border-slate-100">
              <span>Items</span>
              <span>Prices</span>
            </div>
            <div className="divide-y divide-slate-100">
              {bookingDraft.items.map((item, i) => (
                <div key={i} className="py-3 flex justify-between items-center text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">{item.name}</span>
                    <span className="text-xs text-slate-500 ml-2">
                      X{item.qty} • {item.service}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-900">₹{item.qty * item.price}/-</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-slate-200 text-sm">
            <div className="flex justify-between">
              <span className="font-bold text-slate-800">Total</span>
              <span className="font-bold">₹{subtotal}/-</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={promo}
                onChange={(e) => setPromo(e.target.value)}
                placeholder="Discount Code (try LOOP50)"
                className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={applyPromo}
                className="px-4 py-2 rounded-xl bg-[#E8F3F2] text-[#008080] text-xs font-semibold"
              >
                Apply
              </button>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[#D0342C] font-semibold text-xs">
                <span>Discount ({code})</span>
                <span>- ₹{discount}/-</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-bold">
              <span>Grand Total</span>
              <span className="text-[#008080]">₹{grandTotal}/-</span>
            </div>
          </div>

          <div className="border border-[#008080]/25 rounded-2xl p-4 bg-[#F8F9FA] text-xs space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-900">Personal &amp; Pickup Details</p>
              <button
                type="button"
                onClick={() => setEditingDetails(!editingDetails)}
                className="text-xs font-semibold text-[#008080] hover:underline"
              >
                {editingDetails ? 'Done' : 'Edit'}
              </button>
            </div>
            {editingDetails ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    required
                    type="text"
                    placeholder="Full Name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#008080]"
                  />
                  <input
                    required
                    type="tel"
                    placeholder="Mobile Number (+91)"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <input
                  type="email"
                  placeholder="Email (for order status updates)"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#008080]"
                />
                <textarea
                  required
                  rows={2}
                  placeholder="Full Pickup & Delivery Address"
                  value={contactAddress}
                  onChange={(e) => setContactAddress(e.target.value)}
                  className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#008080]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="font-semibold text-slate-800">{contactName || 'Customer'}</p>
                  <p className="text-slate-600 mt-0.5">{contactPhone}</p>
                  {contactEmail && <p className="text-slate-500">{contactEmail}</p>}
                  <p className="text-slate-500 mt-1">{contactAddress}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900 mb-0.5">Schedule</p>
                  <p className="text-slate-600">{bookingDraft.schedule_date}</p>
                  <p className="text-[#008080] font-semibold mt-0.5">{bookingDraft.schedule_slot}</p>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleProceed}
            className="loop-btn-primary w-full py-3.5 text-sm"
          >
            Proceed to Book
          </button>
        </div>
      </div>
    </CustomerShell>
  );
}

export function PaymentStep() {
  const { bookingDraft, customer, createOrder } = useLoop();
  const [method, setMethod] = useState('Wallet');
  const [paying, setPaying] = useState(false);
  const navigate = useNavigate();

  const subtotal = bookingDraft.items.reduce((sum, i) => sum + i.qty * i.price, 0);
  const code = (bookingDraft.discount_code || '').toUpperCase();
  const discount = code === 'LOOP50' || code === 'SAVE50' || code === 'WELCOME50' ? 50 : code === 'LOOP10' ? 10 : 0;
  const total = Math.max(0, subtotal - discount);

  const methods = [
    { id: 'Wallet', label: `Wallet (Balance - ₹${customer?.wallet_balance ?? 1250})` },
    { id: 'UPI', label: 'UPI (google, phone pe, paytm)' },
    { id: 'Card', label: 'Debit / Credit cards' },
    { id: 'Net Banking', label: 'Net Banking' },
    { id: 'Cash on Delivery', label: 'Cash on Delivery' }
  ];

  const handlePay = async () => {
    setPaying(true);
    try {
      const order = await createOrder(method);
      navigate('/book/success', { state: { order } });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <CustomerShell hideBottomNav>
      <div className="max-w-xl mx-auto space-y-5 fade-in">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-xl font-bold text-slate-900">Payment</h1>
        </div>

        <div className="loop-card p-6 space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Order Summary</h3>
            <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 text-xs">
              {bookingDraft.items.map((item, i) => (
                <div key={i} className="px-4 py-2.5 flex justify-between">
                  <span>
                    {item.name} X{item.qty} ({item.service})
                  </span>
                  <span className="font-semibold">₹{item.qty * item.price}/-</span>
                </div>
              ))}
              {discount > 0 && (
                <div className="px-4 py-2.5 flex justify-between text-[#D0342C] font-semibold">
                  <span>Discount</span>
                  <span>- ₹{discount}/-</span>
                </div>
              )}
              <div className="px-4 py-3 flex justify-between font-bold text-sm bg-slate-50">
                <span>Total</span>
                <span>₹{total}/-</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Choose Payment Method</h3>
            <div className="border border-[#008080]/25 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {methods.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center gap-3 px-4 py-3.5 text-sm cursor-pointer hover:bg-[#F8F9FA]"
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={method === m.id}
                    onChange={() => setMethod(m.id)}
                    className="accent-[#008080] w-4 h-4"
                  />
                  <span className="text-slate-800 font-medium text-xs sm:text-sm">{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          <button type="button" disabled={paying} onClick={handlePay} className="loop-btn-primary w-full py-3.5 text-sm">
            {paying ? 'Processing Payment...' : `Pay ₹ ${total}`}
          </button>
        </div>
      </div>
    </CustomerShell>
  );
}

export function BookingSuccess() {
  const { state } = useLocation();
  const order = state?.order;
  const navigate = useNavigate();

  return (
    <CustomerShell hideBottomNav>
      <div className="max-w-md mx-auto py-8 fade-in">
        <div className="loop-card p-8 text-center space-y-5">
          <div className="w-20 h-20 rounded-full bg-[#008080] text-white flex items-center justify-center mx-auto shadow-lg shadow-[#008080]/25">
            <Check className="w-10 h-10 stroke-[3]" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900">Order placed Successfully</h1>
            <p className="text-xs text-slate-500 mt-1">
              Congratulation — your order placed successfully.
            </p>
          </div>

          {order && (
            <div className="border border-[#008080]/25 bg-[#F8F9FA] rounded-2xl p-4 text-left text-xs space-y-1.5">
              <p>
                <span className="font-semibold text-slate-600">Booking id :</span>{' '}
                <span className="font-bold text-slate-900">#{order.id}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Booked on :</span>{' '}
                <span>{new Date(order.created_at).toLocaleDateString('en-GB')}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Booking details :</span>{' '}
                <span>
                  {order.items_count} clothes • ₹{order.total_amount} ({order.payment_method})
                </span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Schedule pickup time :</span>{' '}
                <span>
                  {order.schedule_date} {order.schedule_slot}
                </span>
              </p>
            </div>
          )}

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate(order ? `/track/${order.id}` : '/bookings')}
              className="loop-btn-primary w-full py-3.5 text-sm"
            >
              Track Status
            </button>
            <Link
              to="/"
              className="block w-full py-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              go to home
            </Link>
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}
