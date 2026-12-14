import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import LoopLogo from './LoopLogo';
import {
  ShieldCheck, Lock, Eye, EyeOff, LogOut, Package, Store,
  MessageSquare, Users, RefreshCw, Send, Trash2, Plus
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip
} from 'recharts';
import toast from 'react-hot-toast';

const STAGES = [
  'Order Confirm',
  'Pickup Schedule',
  'Pick up',
  'In process',
  'Ready',
  'Out for Delivery',
  'Delivered',
  'Rejected'
];

export function AdminLogin() {
  const { adminLogin, ADMIN_PATH } = useLoop();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await adminLogin(email, password);
      navigate(ADMIN_PATH);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen loop-mint-aura flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#008080]/20 p-8 shadow-lg fade-in space-y-6">
        <div className="text-center">
          <div className="flex justify-center mb-3">
            <LoopLogo size="md" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Service Provider &amp; Admin</h1>
          <p className="text-xs text-slate-500 mt-1">
            Separate encrypted management portal for Laundry Loop operations
          </p>
        </div>

        <div className="bg-[#E8F3F2] border border-[#008080]/20 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#008080]">
          <span className="flex items-center gap-1.5">
            <Lock className="w-4 h-4" /> AES-256-GCM Encrypted Session
          </span>
          <span>bcrypt-12</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Admin / Provider Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@laundryloop.com"
              className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#008080]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
            <div className="relative">
              <input
                required
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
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
          </div>

          <button type="submit" disabled={loading} className="loop-btn-primary w-full py-3.5 text-sm">
            {loading ? 'Decrypting & Verifying...' : 'Sign In to Management'}
          </button>
        </form>

        <div className="text-center">
          <Link to="/" className="text-xs font-semibold text-slate-500 hover:text-[#008080]">
            ← Back to Customer Portal
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const { API_BASE_URL, ADMIN_PATH, adminUser, adminLogout, getAdminHeaders, socket } = useLoop();
  const [tab, setTab] = useState('orders');
  const [stats, setStats] = useState({ revenue: 0, ongoing: 0, completed: 0, total_orders: 0, active_subscriptions: 0, active_sessions: 0, chart_data: [] });
  const [orders, setOrders] = useState([]);
  const [providers, setProviders] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [newProvider, setNewProvider] = useState({ name: '', area: '', price_per_kg: 12 });
  const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', password: '', role: 'provider' });
  const navigate = useNavigate();

  const loadAll = useCallback(async () => {
    const headers = getAdminHeaders();
    try {
      const [sRes, oRes, pRes, mRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/stats`, { headers }),
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/orders`, { headers }),
        fetch(`${API_BASE_URL}/api/public/providers`),
        fetch(`${API_BASE_URL}/api/messages`, { headers })
      ]);
      if (sRes.status === 401 || sRes.status === 403 || sRes.status === 404) {
        await adminLogout();
        navigate(`${ADMIN_PATH}/login`);
        return;
      }
      if (sRes.ok) setStats(await sRes.json());
      if (oRes.ok) setOrders(await oRes.json());
      if (pRes.ok) setProviders(await pRes.json());
      if (mRes.ok) setMessages(await mRes.json());

      if (adminUser?.role === 'admin') {
        const [uRes, aRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api${ADMIN_PATH}/users`, { headers }),
          fetch(`${API_BASE_URL}/api${ADMIN_PATH}/audit-logs`, { headers })
        ]);
        if (uRes.ok) setUsers(await uRes.json());
        if (aRes.ok) setAuditLogs(await aRes.json());
      }
    } catch {
      toast.error('Failed to sync admin data');
    }
  }, [API_BASE_URL, ADMIN_PATH, adminUser?.role, adminLogout, getAdminHeaders, navigate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) {
      const interval = setInterval(() => loadAll(), 8000);
      return () => clearInterval(interval);
    }
    const refresh = () => loadAll();
    socket.on('new_order', refresh);
    socket.on('status_update', refresh);
    socket.on('new_message', (msg) => setMessages((prev) => [...prev, msg]));
    return () => {
      socket.off('new_order', refresh);
      socket.off('status_update', refresh);
      socket.off('new_message');
    };
  }, [socket, loadAll]);

  const updateOrder = async (id, payload) => {
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/orders/${id}`, {
      method: 'PUT',
      headers: getAdminHeaders(),
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      toast.success(`Order #${id} updated`);
      loadAll();
    } else {
      toast.error('Update failed');
    }
  };

  const deleteOrder = async (id) => {
    if (!window.confirm(`Delete Order #${id}?`)) return;
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/orders/${id}`, {
      method: 'DELETE',
      headers: getAdminHeaders()
    });
    if (res.ok) {
      toast.success(`Order #${id} deleted`);
      loadAll();
    }
  };

  const sendProviderReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    const lastOrder = orders[0];
    await fetch(`${API_BASE_URL}/api/messages`, {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify({
        order_id: lastOrder?.id || '',
        target_session_id: lastOrder?.session_id || null,
        customer_name: lastOrder?.customer_name || 'Customer',
        sender_role: 'provider',
        text: replyText
      })
    });
    setReplyText('');
  };

  const handleAddProvider = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/providers`, {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify(newProvider)
    });
    if (res.ok) {
      toast.success('Laundry provider added');
      setNewProvider({ name: '', area: '', price_per_kg: 12 });
      loadAll();
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/users`, {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify(newUser)
    });
    if (res.ok) {
      toast.success('User created');
      setNewUser({ name: '', email: '', phone: '', password: '', role: 'provider' });
      loadAll();
    }
  };

  const tabs = [
    { id: 'orders', label: 'Orders & Earnings', icon: Package },
    { id: 'providers', label: 'Providers & Pricing', icon: Store },
    { id: 'chat', label: 'Client Messaging', icon: MessageSquare },
    ...(adminUser?.role === 'admin'
      ? [
          { id: 'users', label: 'Users', icon: Users },
          { id: 'security', label: 'AES-256 Security', icon: ShieldCheck }
        ]
      : [])
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#008080]/15 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LoopLogo size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F3F2] text-[#008080] text-[11px] font-bold">
              <Lock className="w-3 h-3" /> Encrypted Admin
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadAll}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <Link
              to="/"
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Customer View
            </Link>
            <button
              type="button"
              onClick={async () => {
                await adminLogout();
                navigate(`${ADMIN_PATH}/login`);
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-50 text-[#D0342C] text-xs font-semibold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Earnings', value: `₹${stats.revenue}`, accent: 'text-[#008080]' },
            { label: 'Ongoing Orders', value: stats.ongoing, accent: 'text-slate-900' },
            { label: 'Delivered', value: stats.completed, accent: 'text-[#22BB33]' },
            { label: 'Total Orders', value: stats.total_orders, accent: 'text-slate-900' },
            { label: 'Active Plans', value: stats.active_subscriptions, accent: 'text-[#008080]' }
          ].map((k) => (
            <div key={k.label} className="loop-card p-5">
              <p className="text-xs font-semibold text-slate-500">{k.label}</p>
              <p className={`text-2xl font-bold mt-1 ${k.accent}`}>{k.value}</p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
                  active
                    ? 'bg-[#008080] text-white border-[#008080]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-[#E8F3F2]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* ORDERS & EARNINGS TAB */}
        {tab === 'orders' && (
          <div className="space-y-6 fade-in">
            <div className="loop-card p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">Order Volume Trend</h2>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.chart_data?.length ? stats.chart_data : [{ date: 'Today', orders: 0 }]}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip />
                    <Line type="monotone" dataKey="orders" stroke="#008080" strokeWidth={2.5} dot={{ fill: '#008080', r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="loop-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-[#E8F3F2] text-xs font-bold text-[#008080] border-b border-[#008080]/15">
                      <th className="px-5 py-3.5">Order Id</th>
                      <th className="px-5 py-3.5">Customer &amp; Pickup</th>
                      <th className="px-5 py-3.5">Provider &amp; Items</th>
                      <th className="px-5 py-3.5">Process Stage</th>
                      <th className="px-5 py-3.5">Payment</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-5 py-4 font-mono font-bold text-[#008080] text-xs">#{o.id}</td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-slate-900">{o.customer_name}</div>
                          <div className="text-xs text-slate-500">{o.phone}</div>
                          <div className="text-[11px] text-slate-400">{o.schedule_date} • {o.schedule_slot}</div>
                        </td>
                        <td className="px-5 py-4 text-xs">
                          <div className="font-semibold text-slate-800">{o.provider_name}</div>
                          <div className="text-slate-500">{o.items_count} clothes ({o.service_summary})</div>
                        </td>
                        <td className="px-5 py-4">
                          <select
                            value={o.status}
                            onChange={(e) => updateOrder(o.id, { status: e.target.value })}
                            className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() =>
                              updateOrder(o.id, {
                                payment_status: o.payment_status === 'Paid' ? 'Unpaid' : 'Paid'
                              })
                            }
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                              o.payment_status === 'Paid'
                                ? 'bg-emerald-50 text-[#22BB33] border border-emerald-200'
                                : 'bg-rose-50 text-[#D0342C] border border-rose-200'
                            }`}
                          >
                            {o.payment_status} ({o.payment_method})
                          </button>
                        </td>
                        <td className="px-5 py-4 text-right font-bold text-slate-900">₹{o.total_amount}</td>
                        <td className="px-5 py-4 text-right">
                          {adminUser?.role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => deleteOrder(o.id)}
                              className="p-1.5 rounded-lg text-[#D0342C] hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* PROVIDERS & PRICING TAB */}
        {tab === 'providers' && (
          <div className="space-y-6 fade-in">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {providers.map((p) => (
                <div key={p.id} className="loop-card p-5 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-slate-900">{p.name}</h3>
                      <p className="text-xs text-slate-500">{p.area} • {p.distance_km} km</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#E8F3F2] text-[#008080] text-xs font-bold">
                      ₹{p.price_per_kg} / Kg
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(p.pricing || []).map((item) => (
                      <span key={item.name} className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        {item.name}: <b>₹{item.price}</b>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {adminUser?.role === 'admin' && (
              <form onSubmit={handleAddProvider} className="loop-card p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Add Laundry Provider</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    required
                    type="text"
                    placeholder="Provider Name"
                    value={newProvider.name}
                    onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })}
                    className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <input
                    required
                    type="text"
                    placeholder="Area (e.g. Bandra West)"
                    value={newProvider.area}
                    onChange={(e) => setNewProvider({ ...newProvider, area: e.target.value })}
                    className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <input
                    required
                    type="number"
                    placeholder="Price / Kg (₹)"
                    value={newProvider.price_per_kg}
                    onChange={(e) => setNewProvider({ ...newProvider, price_per_kg: e.target.value })}
                    className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <button type="submit" className="loop-btn-primary py-2.5 text-xs flex items-center justify-center gap-1">
                    <Plus className="w-4 h-4" /> Add Provider
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* CLIENT MESSAGING TAB */}
        {tab === 'chat' && (
          <div className="loop-card overflow-hidden flex flex-col h-[65vh] fade-in">
            <div className="p-4 bg-[#E8F3F2] border-b border-[#008080]/15">
              <h3 className="font-bold text-slate-900 text-sm">Client Messages</h3>
              <p className="text-xs text-slate-600">Real-time chat synced with Customer Portal</p>
            </div>
            <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-[#F8F9FA]">
              {messages.map((m) => {
                const isProv = m.sender_role === 'provider';
                return (
                  <div key={m.id} className={`flex ${isProv ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${
                        isProv ? 'bg-[#008080] text-white' : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      <p>{m.text}</p>
                      <span className={`block text-[10px] mt-1 ${isProv ? 'text-white/75' : 'text-slate-400'}`}>
                        {m.customer_name} • Order #{m.order_id}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <form onSubmit={sendProviderReply} className="p-3 bg-white border-t border-slate-200 flex gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Reply to client..."
                className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
              />
              <button type="submit" className="loop-btn-primary px-5 py-2.5 text-xs flex items-center gap-1.5">
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </div>
        )}

        {/* USERS TAB */}
        {tab === 'users' && (
          <div className="space-y-6 fade-in">
            <div className="loop-card overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[#E8F3F2] text-xs font-bold text-[#008080]">
                    <th className="px-5 py-3">Name &amp; Email</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Plan</th>
                    <th className="px-5 py-3">Wallet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3">
                        <div className="font-bold text-slate-900">{u.name}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-5 py-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-xs font-semibold">{u.role}</span>
                      </td>
                      <td className="px-5 py-3 text-xs">{u.subscription_plan}</td>
                      <td className="px-5 py-3 text-xs font-bold text-[#008080]">₹{u.wallet_balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleAddUser} className="loop-card p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Create Admin / Service Provider / Customer</h3>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <input
                  required
                  type="text"
                  placeholder="Full Name"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  required
                  type="password"
                  placeholder="Password"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="provider">Service Provider</option>
                  <option value="admin">Admin</option>
                  <option value="customer">Customer</option>
                </select>
                <button type="submit" className="loop-btn-primary py-2 text-xs">
                  Add User
                </button>
              </div>
            </form>
          </div>
        )}

        {/* AES-256 SECURITY TAB */}
        {tab === 'security' && (
          <div className="loop-card overflow-hidden fade-in">
            <div className="p-5 bg-[#E8F3F2] border-b border-[#008080]/15 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">AES-256-GCM Encrypted Admin Audit Logs</h3>
                <p className="text-xs text-slate-600">Decrypted dynamically with server-side authenticated cipher</p>
              </div>
              <span className="text-xs font-bold text-[#008080]">{auditLogs.length} events</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">Admin</th>
                    <th className="px-5 py-3">Decrypted Details</th>
                    <th className="px-5 py-3">Cipher</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-3 font-mono font-bold text-slate-900">{log.action}</td>
                      <td className="px-5 py-3">{log.admin_name}</td>
                      <td className="px-5 py-3 font-mono text-slate-600 max-w-md truncate">{JSON.stringify(log.details)}</td>
                      <td className="px-5 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#22BB33] font-semibold">
                          {log.encrypted_verified ? 'AES-256-GCM Verified' : 'Error'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
