import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLoop } from '../context/LoopContext';
import LoopLogo from './LoopLogo';
import {
  ClipboardList, Eye, EyeOff, LogOut, Package, Store,
  MessageSquare, Users, RefreshCw, Send, Trash2, Plus, Pencil, Check, X,
  Boxes, Cog, Search, PanelLeftClose, PanelLeftOpen, Menu, AlertTriangle, Minus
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
            Sign in to manage orders, providers, and accounts
          </p>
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
            {loading ? 'Signing in...' : 'Sign In'}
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
  const { API_BASE_URL, ADMIN_PATH, adminUser, adminLogout, getAdminHeaders, socket, fetchProviders } = useLoop();
  const [tab, setTab] = useState('orders');
  const [stats, setStats] = useState({ revenue: 0, ongoing: 0, completed: 0, total_orders: 0, active_subscriptions: 0, active_sessions: 0, chart_data: [] });
  const [orders, setOrders] = useState([]);
  const [providers, setProviders] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [notificationLogs, setNotificationLogs] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [machines, setMachines] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingInventory, setEditingInventory] = useState(null);
  const [newInventory, setNewInventory] = useState({
    name: '',
    category: 'Detergent & Wash',
    quantity: 10,
    unit: 'Liters',
    min_stock: 10,
    cost_per_unit: 180,
    supplier: ''
  });
  const [editingMachine, setEditingMachine] = useState(null);
  const [newMachine, setNewMachine] = useState({
    name: '',
    machine_code: '',
    type: 'Washer',
    capacity_kg: 15,
    status: 'Available',
    notes: ''
  });
  const [replyText, setReplyText] = useState('');
  const [notifyChannel, setNotifyChannel] = useState('both');
  const [targetOrderId, setTargetOrderId] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [editingProvider, setEditingProvider] = useState(null);
  const [savingProvider, setSavingProvider] = useState(false);
  const [newProvider, setNewProvider] = useState({ name: '', area: '', price_per_kg: 49 });
  const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', password: '', role: 'provider' });
  const navigate = useNavigate();

  const loadAll = useCallback(async () => {
    const headers = getAdminHeaders();
    try {
      const [sRes, oRes, pRes, mRes, invRes, machRes, nRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/stats`, { headers }),
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/orders`, { headers }),
        fetch(`${API_BASE_URL}/api/public/providers`),
        fetch(`${API_BASE_URL}/api/messages`, { headers }),
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/inventory`, { headers }),
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/machines`, { headers }),
        fetch(`${API_BASE_URL}/api${ADMIN_PATH}/notifications`, { headers })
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
      if (invRes.ok) setInventory(await invRes.json());
      if (machRes.ok) setMachines(await machRes.json());
      if (nRes.ok) setNotificationLogs(await nRes.json());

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
      const interval = setInterval(() => {
        if (document.visibilityState === 'visible') loadAll();
      }, 25000);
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
    const selectedOrder =
      orders.find((o) => o.id === targetOrderId) || orders[0];
    const res = await fetch(`${API_BASE_URL}/api/messages`, {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify({
        order_id: selectedOrder?.id || targetOrderId || '',
        target_session_id: selectedOrder?.session_id || null,
        customer_name: selectedOrder?.customer_name || 'Customer',
        customer_phone: recipientPhone || selectedOrder?.phone || '',
        sender_role: 'provider',
        text: replyText,
        notify_channel: notifyChannel,
        recipient_email: recipientEmail || selectedOrder?.customer_email || '',
        recipient_phone: recipientPhone || selectedOrder?.phone || ''
      })
    });
    if (res.ok) {
      const data = await res.json();
      setReplyText('');
      const sentOk = (data.notifications || []).filter((n) => n.ok).map((n) => n.channel.toUpperCase());
      const unconfigured = (data.notifications || []).filter((n) => n.status === 'not_configured');
      if (sentOk.length > 0) {
        toast.success(`Message sent + notified via ${sentOk.join(' & ')}`);
      } else if (unconfigured.length > 0) {
        toast('Saved to chat (configure RESEND_API_KEY / FAST2SMS_API_KEY for live Email/SMS)');
      } else {
        toast.success('Message sent');
      }
      loadAll();
    }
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
      setNewProvider({ name: '', area: '', price_per_kg: 49 });
      loadAll();
      fetchProviders();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || 'Failed to add provider');
    }
  };

  const startEditProvider = (provider) => {
    setEditingProvider({
      id: provider.id,
      name: provider.name || '',
      area: provider.area || '',
      distance_km: provider.distance_km ?? 2.0,
      price_per_kg: provider.price_per_kg ?? 49,
      badge_text: provider.badge_text || 'Free pickup & deliver',
      pricing: (provider.pricing || []).map((item) => ({ ...item }))
    });
  };

  const updateEditItem = (idx, field, value) => {
    setEditingProvider((prev) => {
      if (!prev) return prev;
      const nextPricing = prev.pricing.map((item, i) =>
        i === idx
          ? {
              ...item,
              [field]: field === 'price' ? Math.max(0, Number(value || 0)) : value,
              ...(field === 'name'
                ? { item_key: String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_') }
                : {})
            }
          : item
      );
      return { ...prev, pricing: nextPricing };
    });
  };

  const addEditItem = () => {
    setEditingProvider((prev) =>
      prev
        ? {
            ...prev,
            pricing: [
              ...prev.pricing,
              { item_key: `item_${prev.pricing.length + 1}`, name: '', service: 'Wash & Iron', price: 30 }
            ]
          }
        : prev
    );
  };

  const removeEditItem = (idx) => {
    setEditingProvider((prev) =>
      prev
        ? {
            ...prev,
            pricing: prev.pricing.filter((_, i) => i !== idx)
          }
        : prev
    );
  };

  const handleSaveProvider = async (e) => {
    e.preventDefault();
    if (!editingProvider) return;
    if (!editingProvider.name.trim() || !editingProvider.area.trim()) {
      toast.error('Provider name and area are required');
      return;
    }

    const cleanedPricing = editingProvider.pricing
      .filter((item) => item.name && item.name.trim())
      .map((item) => ({
        item_key: item.item_key || item.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: item.name.trim(),
        service: (item.service || 'Wash & Iron').trim(),
        price: Math.max(1, Number(item.price || 1))
      }));

    setSavingProvider(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/providers/${editingProvider.id}`, {
        method: 'PUT',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          name: editingProvider.name.trim(),
          area: editingProvider.area.trim(),
          distance_km: Number(editingProvider.distance_km || 0),
          price_per_kg: Number(editingProvider.price_per_kg || 0),
          badge_text: editingProvider.badge_text.trim(),
          pricing: cleanedPricing
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Failed to update provider');
      }
      toast.success(`Updated ${editingProvider.name.trim()}`);
      setEditingProvider(null);
      loadAll();
      fetchProviders();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProvider(false);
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
      toast.success('Staff member added');
      setNewUser({ name: '', email: '', phone: '', password: '', role: 'provider' });
      loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || 'Failed to add staff member');
    }
  };

  const handleAddInventory = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/inventory`, {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify(newInventory)
    });
    if (res.ok) {
      toast.success('Inventory item added');
      setNewInventory({
        name: '',
        category: 'Detergent & Wash',
        quantity: 10,
        unit: 'Liters',
        min_stock: 10,
        cost_per_unit: 180,
        supplier: ''
      });
      loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || 'Failed to add inventory item');
    }
  };

  const handleUpdateInventory = async (id, payload) => {
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/inventory/${id}`, {
      method: 'PUT',
      headers: getAdminHeaders(),
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      toast.success('Inventory updated');
      setEditingInventory(null);
      loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || 'Failed to update inventory');
    }
  };

  const handleDeleteInventory = async (id) => {
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/inventory/${id}`, {
      method: 'DELETE',
      headers: getAdminHeaders()
    });
    if (res.ok) {
      toast.success('Inventory item removed');
      loadAll();
    }
  };

  const handleAddMachine = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/machines`, {
      method: 'POST',
      headers: getAdminHeaders(),
      body: JSON.stringify(newMachine)
    });
    if (res.ok) {
      toast.success('Machine added');
      setNewMachine({
        name: '',
        machine_code: '',
        type: 'Washer',
        capacity_kg: 15,
        status: 'Available',
        notes: ''
      });
      loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || 'Failed to add machine');
    }
  };

  const handleUpdateMachine = async (id, payload) => {
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/machines/${id}`, {
      method: 'PUT',
      headers: getAdminHeaders(),
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      toast.success('Machine updated');
      setEditingMachine(null);
      loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message || 'Failed to update machine');
    }
  };

  const handleDeleteMachine = async (id) => {
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/machines/${id}`, {
      method: 'DELETE',
      headers: getAdminHeaders()
    });
    if (res.ok) {
      toast.success('Machine removed');
      loadAll();
    }
  };

  const lowStockCount = inventory.filter((item) => Number(item.quantity) <= Number(item.min_stock)).length;
  const runningMachinesCount = machines.filter((m) => m.status === 'Running').length;

  const q = searchQuery.trim().toLowerCase();
  const filteredOrders = q
    ? orders.filter(
        (o) =>
          String(o.id).toLowerCase().includes(q) ||
          String(o.customer_name).toLowerCase().includes(q) ||
          String(o.provider_name).toLowerCase().includes(q) ||
          String(o.status).toLowerCase().includes(q)
      )
    : orders;
  const filteredInventory = q
    ? inventory.filter(
        (item) =>
          String(item.name).toLowerCase().includes(q) ||
          String(item.category).toLowerCase().includes(q) ||
          String(item.supplier).toLowerCase().includes(q)
      )
    : inventory;
  const filteredMachines = q
    ? machines.filter(
        (m) =>
          String(m.name).toLowerCase().includes(q) ||
          String(m.machine_code).toLowerCase().includes(q) ||
          String(m.type).toLowerCase().includes(q) ||
          String(m.status).toLowerCase().includes(q) ||
          String(m.assigned_order_id).toLowerCase().includes(q)
      )
    : machines;

  const tabs = [
    { id: 'orders', label: 'Orders & Earnings', icon: Package, badge: orders.length },
    { id: 'providers', label: 'Providers & Pricing', icon: Store, badge: providers.length },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Boxes,
      badge: lowStockCount > 0 ? `${lowStockCount} Low` : inventory.length,
      alert: lowStockCount > 0
    },
    {
      id: 'machines',
      label: 'Machinery',
      icon: Cog,
      badge: `${runningMachinesCount}/${machines.length}`
    },
    { id: 'chat', label: 'Messaging', icon: MessageSquare, badge: messages.length },
    ...(adminUser?.role === 'admin'
      ? [
          { id: 'users', label: 'Staff & Users', icon: Users, badge: users.length },
          { id: 'audit', label: 'Audit Logs', icon: ClipboardList }
        ]
      : [])
  ];

  const handleSignOut = async () => {
    await adminLogout();
    navigate(`${ADMIN_PATH}/login`);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Access Bar / Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-white border-r border-[#008080]/15 flex flex-col justify-between transition-all duration-200 shrink-0 ${
          sidebarOpen ? 'w-64' : 'w-20'
        } ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          <div className="h-16 px-4 border-b border-[#008080]/15 flex items-center justify-between gap-2">
            {sidebarOpen ? <LoopLogo size="sm" /> : <span className="text-base font-bold text-[#008080] mx-auto">LL</span>}
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              title={sidebarOpen ? 'Collapse access bar' : 'Expand access bar'}
            >
              {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-1">
            {sidebarOpen && (
              <p className="px-3 pt-1 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Access Bar
              </p>
            )}
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setMobileNavOpen(false);
                  }}
                  title={t.label}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-[#008080] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-[#E8F3F2] hover:text-[#008080]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {sidebarOpen && <span className="truncate">{t.label}</span>}
                  </span>
                  {sidebarOpen && t.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : t.alert
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 border-t border-slate-100 space-y-2">
          {sidebarOpen && (
            <div className="px-3 py-2 rounded-xl bg-[#F8F9FA] border border-slate-200/80">
              <p className="text-xs font-bold text-slate-900 truncate">{adminUser?.name || 'Admin'}</p>
              <p className="text-[11px] text-slate-500 capitalize">{adminUser?.role || 'staff'}</p>
            </div>
          )}
          <Link
            to="/"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-2"
            title="Customer View"
          >
            <Store className="w-3.5 h-3.5 shrink-0" />
            {sidebarOpen && <span>Customer View</span>}
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full px-3 py-2 rounded-xl bg-rose-50 text-[#D0342C] text-xs font-semibold hover:bg-rose-100 flex items-center justify-center gap-2"
            title="Exit"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {sidebarOpen && <span>Exit</span>}
          </button>
        </div>
      </aside>

      {/* Main Content + Top Toolbar */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#008080]/15 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                title="Open access bar"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search orders, inventory, machines..."
                  className="w-full border border-slate-200 bg-[#F8F9FA] rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-[#008080] focus:bg-white"
                />
              </div>
            </div>

            {/* Quick Action Toolbar */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTab('inventory')}
                className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E8F3F2] text-[#008080] text-xs font-semibold hover:bg-[#d8ecea]"
              >
                <Plus className="w-3.5 h-3.5" /> Stock
              </button>
              <button
                type="button"
                onClick={() => setTab('machines')}
                className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E8F3F2] text-[#008080] text-xs font-semibold hover:bg-[#d8ecea]"
              >
                <Cog className="w-3.5 h-3.5" /> Machines
              </button>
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
                className="hidden md:inline-flex px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Customer View
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-xl bg-rose-50 text-[#D0342C] text-xs font-semibold flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" /> Exit
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Total Earnings', value: `₹${stats.revenue}`, accent: 'text-[#008080]' },
              { label: 'Ongoing Orders', value: stats.ongoing, accent: 'text-slate-900' },
              { label: 'Delivered', value: stats.completed, accent: 'text-[#22BB33]' },
              { label: 'Active Plans', value: stats.active_subscriptions, accent: 'text-[#008080]' },
              { label: 'Low Stock Alerts', value: lowStockCount, accent: lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600' },
              { label: 'Machines Running', value: `${runningMachinesCount} / ${machines.length}`, accent: 'text-[#008080]' }
            ].map((k) => (
              <div key={k.label} className="loop-card p-4">
                <p className="text-[11px] font-semibold text-slate-500">{k.label}</p>
                <p className={`text-xl font-bold mt-1 ${k.accent}`}>{k.value}</p>
              </div>
            ))}
          </div>

          {/* Quick Pill Access Tabs (also accessible on mobile) */}
          <div className="flex flex-wrap gap-2 lg:hidden">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                    active
                      ? 'bg-[#008080] text-white border-[#008080]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-[#E8F3F2]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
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
                    {filteredOrders.map((o) => (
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
              {providers.map((p) => {
                const isEditing = editingProvider?.id === p.id;
                if (isEditing) {
                  return (
                    <form
                      key={p.id}
                      onSubmit={handleSaveProvider}
                      className="loop-card p-5 space-y-4 border-[#008080]/40 bg-white"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#008080]">
                          Edit Provider
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            disabled={savingProvider}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#008080] text-white text-xs font-semibold hover:bg-[#006666]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {savingProvider ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProvider(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <X className="w-3.5 h-3.5" /> Cancel
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Provider Name</label>
                          <input
                            required
                            type="text"
                            value={editingProvider.name}
                            onChange={(e) => setEditingProvider({ ...editingProvider, name: e.target.value })}
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#008080]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Area</label>
                          <input
                            required
                            type="text"
                            value={editingProvider.area}
                            onChange={(e) => setEditingProvider({ ...editingProvider, area: e.target.value })}
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#008080]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Price / Kg (₹)</label>
                          <input
                            required
                            type="number"
                            min="1"
                            value={editingProvider.price_per_kg}
                            onChange={(e) => setEditingProvider({ ...editingProvider, price_per_kg: e.target.value })}
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#008080]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Distance (km)</label>
                          <input
                            required
                            type="number"
                            step="0.1"
                            min="0.1"
                            value={editingProvider.distance_km}
                            onChange={(e) => setEditingProvider({ ...editingProvider, distance_km: e.target.value })}
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#008080]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Highlight Tag</label>
                        <input
                          type="text"
                          value={editingProvider.badge_text}
                          onChange={(e) => setEditingProvider({ ...editingProvider, badge_text: e.target.value })}
                          placeholder="e.g. Free pickup & deliver"
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#008080]"
                        />
                      </div>

                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-600">Item Pricing (₹)</span>
                          <button
                            type="button"
                            onClick={addEditItem}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#008080] hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Item
                          </button>
                        </div>
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {editingProvider.pricing.map((item, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                              <input
                                required
                                type="text"
                                placeholder="Item"
                                value={item.name}
                                onChange={(e) => updateEditItem(idx, 'name', e.target.value)}
                                className="col-span-4 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#008080]"
                              />
                              <input
                                type="text"
                                placeholder="Service"
                                value={item.service}
                                onChange={(e) => updateEditItem(idx, 'service', e.target.value)}
                                className="col-span-4 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#008080]"
                              />
                              <input
                                required
                                type="number"
                                min="1"
                                placeholder="₹"
                                value={item.price}
                                onChange={(e) => updateEditItem(idx, 'price', e.target.value)}
                                className="col-span-3 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#008080]"
                              />
                              <button
                                type="button"
                                onClick={() => removeEditItem(idx)}
                                className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600 flex justify-center"
                                title="Remove item"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </form>
                  );
                }

                return (
                  <div key={p.id} className="loop-card p-5 space-y-2.5">
                    <div className="flex justify-between items-start gap-3">
                      <div>
                        <h3 className="font-bold text-slate-900">{p.name}</h3>
                        <p className="text-xs text-slate-500">
                          {p.area} • {p.distance_km} km
                          {p.badge_text ? ` • ${p.badge_text}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-[#E8F3F2] text-[#008080] text-xs font-bold">
                          ₹{p.price_per_kg} / Kg
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditProvider(p)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#008080]"
                          title="Edit provider & pricing"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(p.pricing || []).map((item, idx) => (
                        <span key={`${item.name}-${idx}`} className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                          {item.name}: <b>₹{item.price}</b>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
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

        {/* CLIENT MESSAGING & REAL-TIME SMS/EMAIL TAB */}
        {tab === 'chat' && (
          <div className="space-y-6 fade-in">
            <div className="loop-card overflow-hidden flex flex-col h-[62vh]">
              <div className="p-4 bg-[#E8F3F2] border-b border-[#008080]/15 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Client Messaging (Chat + SMS + Email)</h3>
                  <p className="text-xs text-slate-600">Send real-time messages in-app, by SMS, or by Email</p>
                </div>
                <select
                  value={targetOrderId}
                  onChange={(e) => {
                    const ord = orders.find((o) => o.id === e.target.value);
                    setTargetOrderId(e.target.value);
                    if (ord) {
                      setRecipientEmail(ord.customer_email || '');
                      setRecipientPhone(ord.phone || '');
                    }
                  }}
                  className="border border-slate-200 bg-white rounded-xl px-3 py-1.5 text-xs"
                >
                  <option value="">Latest Order ({orders[0]?.id || 'None'})</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.id} — {o.customer_name} ({o.phone})
                    </option>
                  ))}
                </select>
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
                          {m.customer_name} • Order #{m.order_id || 'General'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={sendProviderReply} className="p-3 bg-white border-t border-slate-200 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={notifyChannel}
                    onChange={(e) => setNotifyChannel(e.target.value)}
                    className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    <option value="both">Chat + Email &amp; SMS</option>
                    <option value="email">Chat + Email</option>
                    <option value="sms">Chat + SMS</option>
                    <option value="chat">In-App Chat Only</option>
                  </select>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="Customer Email (optional override)"
                    className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  />
                  <input
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="Customer Phone +91..."
                    className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write message to send..."
                    className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
                  />
                  <button type="submit" className="loop-btn-primary px-5 py-2.5 text-xs flex items-center gap-1.5">
                    <Send className="w-4 h-4" /> Send
                  </button>
                </div>
              </form>
            </div>

            {/* Delivery Logs */}
            <div className="loop-card overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                <h4 className="text-xs font-bold text-slate-800">Recent Email &amp; SMS Delivery Log</h4>
                <span className="text-[11px] text-slate-500">{notificationLogs.length} dispatches</span>
              </div>
              <div className="overflow-x-auto max-h-56">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="px-4 py-2.5">Channel</th>
                      <th className="px-4 py-2.5">Recipient</th>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Message</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {notificationLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-4 text-center text-slate-400">
                          No outbound Email/SMS alerts triggered yet.
                        </td>
                      </tr>
                    ) : (
                      notificationLogs.map((n) => (
                        <tr key={n.id}>
                          <td className="px-4 py-2.5 font-semibold uppercase">{n.channel}</td>
                          <td className="px-4 py-2.5">{n.recipient}</td>
                          <td className="px-4 py-2.5 font-mono">{n.order_id || '—'}</td>
                          <td className="px-4 py-2.5 max-w-xs truncate text-slate-600">{n.message}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                n.status === 'sent'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : n.status === 'not_configured'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {n.status} ({n.provider})
                            </span>
                            {n.error_detail && (
                              <p className="text-[11px] text-rose-600 mt-1 max-w-xs break-words">
                                {n.error_detail}
                              </p>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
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
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add Staff Member</h3>
                <p className="text-xs text-slate-500">Create Service Provider or Admin staff accounts (customers sign in automatically with Google or Email)</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <input
                  required
                  type="text"
                  placeholder="Staff Name"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Staff Email"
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
                </select>
                <button type="submit" className="loop-btn-primary py-2 text-xs">
                  Add Staff
                </button>
              </div>
            </form>
          </div>
        )}

        {/* INVENTORY MANAGEMENT TAB */}
        {tab === 'inventory' && (
          <div className="space-y-6 fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="loop-card p-4">
                <p className="text-xs font-semibold text-slate-500">Tracked Supplies</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{inventory.length}</p>
              </div>
              <div className="loop-card p-4">
                <p className="text-xs font-semibold text-slate-500">Low Stock Alerts</p>
                <p className={`text-2xl font-bold mt-1 ${lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {lowStockCount}
                </p>
              </div>
              <div className="loop-card p-4">
                <p className="text-xs font-semibold text-slate-500">Stock Value</p>
                <p className="text-2xl font-bold text-[#008080] mt-1">
                  ₹{inventory.reduce((sum, i) => sum + Number(i.quantity || 0) * Number(i.cost_per_unit || 0), 0)}
                </p>
              </div>
            </div>

            <div className="loop-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#E8F3F2] text-xs font-bold text-[#008080] border-b border-[#008080]/15">
                      <th className="px-4 py-3.5">Item &amp; Supplier</th>
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">Current Stock</th>
                      <th className="px-4 py-3.5">Unit Cost</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInventory.map((item) => {
                      const isLow = Number(item.quantity) <= Number(item.min_stock);
                      const isEditing = editingInventory?.id === item.id;

                      if (isEditing) {
                        return (
                          <tr key={item.id} className="bg-[#F8F9FA]">
                            <td className="px-4 py-3 space-y-1">
                              <input
                                type="text"
                                value={editingInventory.name}
                                onChange={(e) => setEditingInventory({ ...editingInventory, name: e.target.value })}
                                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                              />
                              <input
                                type="text"
                                placeholder="Supplier"
                                value={editingInventory.supplier || ''}
                                onChange={(e) => setEditingInventory({ ...editingInventory, supplier: e.target.value })}
                                className="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] bg-white"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="text"
                                value={editingInventory.category}
                                onChange={(e) => setEditingInventory({ ...editingInventory, category: e.target.value })}
                                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                              />
                            </td>
                            <td className="px-4 py-3 flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                value={editingInventory.quantity}
                                onChange={(e) => setEditingInventory({ ...editingInventory, quantity: e.target.value })}
                                className="w-20 border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                              />
                              <input
                                type="text"
                                value={editingInventory.unit}
                                onChange={(e) => setEditingInventory({ ...editingInventory, unit: e.target.value })}
                                className="w-20 border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min="0"
                                value={editingInventory.cost_per_unit}
                                onChange={(e) => setEditingInventory({ ...editingInventory, cost_per_unit: e.target.value })}
                                className="w-24 border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min="0"
                                title="Minimum stock alert level"
                                value={editingInventory.min_stock}
                                onChange={(e) => setEditingInventory({ ...editingInventory, min_stock: e.target.value })}
                                className="w-20 border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                              />
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => handleUpdateInventory(item.id, editingInventory)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#008080] text-white text-xs font-semibold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingInventory(null)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                              >
                                Cancel
                              </button>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-slate-900">{item.name}</p>
                            <p className="text-[11px] text-slate-500">{item.supplier || 'Direct Supplier'}</p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">{item.category}</td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleUpdateInventory(item.id, { delta: -1 })}
                                className="w-6 h-6 rounded-md border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100"
                                title="Use 1 unit"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-bold text-slate-900 min-w-[70px] text-center">
                                {item.quantity} {item.unit}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateInventory(item.id, { delta: 5 })}
                                className="px-1.5 h-6 rounded-md bg-[#E8F3F2] text-[#008080] text-[11px] font-bold hover:bg-[#d7ecea]"
                                title="Restock +5"
                              >
                                +5
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-slate-700">₹{item.cost_per_unit}</td>
                          <td className="px-4 py-3.5">
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[11px] font-bold">
                                <AlertTriangle className="w-3 h-3" /> Low (min {item.min_stock})
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                In Stock
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => setEditingInventory({ ...item })}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#008080]"
                              title="Edit item"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {adminUser?.role === 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteInventory(item.id)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                                title="Delete item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <form onSubmit={handleAddInventory} className="loop-card p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Add Inventory Supply</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
                <input
                  required
                  type="text"
                  placeholder="Item Name"
                  value={newInventory.name}
                  onChange={(e) => setNewInventory({ ...newInventory, name: e.target.value })}
                  className="lg:col-span-2 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newInventory.category}
                  onChange={(e) => setNewInventory({ ...newInventory, category: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  min="0"
                  placeholder="Qty"
                  value={newInventory.quantity}
                  onChange={(e) => setNewInventory({ ...newInventory, quantity: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Unit (Liters)"
                  value={newInventory.unit}
                  onChange={(e) => setNewInventory({ ...newInventory, unit: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Cost ₹/unit"
                  value={newInventory.cost_per_unit}
                  onChange={(e) => setNewInventory({ ...newInventory, cost_per_unit: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <button type="submit" className="loop-btn-primary py-2 text-xs flex items-center justify-center gap-1">
                  <Plus className="w-4 h-4" /> Add Stock
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MACHINERY MANAGEMENT TAB */}
        {tab === 'machines' && (
          <div className="space-y-6 fade-in">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Total Machines', value: machines.length, color: 'text-slate-900' },
                { label: 'Running Now', value: machines.filter((m) => m.status === 'Running').length, color: 'text-[#008080]' },
                { label: 'Available', value: machines.filter((m) => m.status === 'Available').length, color: 'text-emerald-600' },
                { label: 'Maintenance', value: machines.filter((m) => m.status === 'Maintenance').length, color: 'text-amber-600' }
              ].map((stat) => (
                <div key={stat.label} className="loop-card p-4">
                  <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                  <p className={`text-2xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMachines.map((m) => {
                const isEditing = editingMachine?.id === m.id;
                if (isEditing) {
                  return (
                    <div key={m.id} className="loop-card p-5 space-y-3 border-[#008080]/40 bg-white">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold uppercase text-[#008080]">Edit Machine</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateMachine(m.id, editingMachine)}
                            className="px-3 py-1.5 rounded-lg bg-[#008080] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMachine(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Machine Name"
                          value={editingMachine.name}
                          onChange={(e) => setEditingMachine({ ...editingMachine, name: e.target.value })}
                          className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Code (WM-101)"
                          value={editingMachine.machine_code}
                          onChange={(e) => setEditingMachine({ ...editingMachine, machine_code: e.target.value })}
                          className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <select
                          value={editingMachine.type}
                          onChange={(e) => setEditingMachine({ ...editingMachine, type: e.target.value })}
                          className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        >
                          {['Washer', 'Dryer', 'Dry Cleaner', 'Steam Press', 'Folder'].map((tp) => (
                            <option key={tp} value={tp}>{tp}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          placeholder="Capacity (kg)"
                          value={editingMachine.capacity_kg}
                          onChange={(e) => setEditingMachine({ ...editingMachine, capacity_kg: e.target.value })}
                          className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Last Serviced (YYYY-MM-DD)"
                          value={editingMachine.last_serviced || ''}
                          onChange={(e) => setEditingMachine({ ...editingMachine, last_serviced: e.target.value })}
                          className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Notes"
                          value={editingMachine.notes || ''}
                          onChange={(e) => setEditingMachine({ ...editingMachine, notes: e.target.value })}
                          className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                  );
                }

                const badgeColor =
                  m.status === 'Running'
                    ? 'bg-[#E8F3F2] text-[#008080]'
                    : m.status === 'Available'
                      ? 'bg-emerald-50 text-emerald-700'
                      : m.status === 'Maintenance'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-500';

                return (
                  <div key={m.id} className="loop-card p-5 space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                            {m.machine_code}
                          </span>
                          <h3 className="font-bold text-slate-900 text-sm">{m.name}</h3>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {m.type} • {m.capacity_kg} kg • {m.cycles_completed || 0} cycles
                          {m.last_serviced ? ` • Serviced ${m.last_serviced}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeColor}`}>
                          {m.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingMachine({ ...m })}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#008080]"
                          title="Edit machine"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {adminUser?.role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMachine(m.id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            title="Delete machine"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                      <select
                        value={m.status}
                        onChange={(e) => handleUpdateMachine(m.id, { status: e.target.value })}
                        className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold bg-[#F8F9FA]"
                      >
                        {['Available', 'Running', 'Maintenance', 'Offline'].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>

                      <select
                        value={m.assigned_order_id || ''}
                        onChange={(e) =>
                          handleUpdateMachine(m.id, {
                            assigned_order_id: e.target.value,
                            status: e.target.value ? 'Running' : 'Available'
                          })
                        }
                        className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-[#F8F9FA]"
                      >
                        <option value="">Unassigned (Idle)</option>
                        {orders
                          .filter((o) => o.status !== 'Delivered' && o.status !== 'Rejected')
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              Order #{o.id} ({o.customer_name})
                            </option>
                          ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleUpdateMachine(m.id, { increment_cycle: true })}
                        className="px-3 py-1.5 rounded-xl border border-[#008080]/30 text-[#008080] text-xs font-semibold hover:bg-[#E8F3F2]"
                      >
                        +1 Cycle Done
                      </button>
                    </div>
                    {m.notes && <p className="text-[11px] text-slate-500">{m.notes}</p>}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddMachine} className="loop-card p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Add Laundry Machine</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <input
                  required
                  type="text"
                  placeholder="Machine Name"
                  value={newMachine.name}
                  onChange={(e) => setNewMachine({ ...newMachine, name: e.target.value })}
                  className="lg:col-span-2 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Code (WM-103)"
                  value={newMachine.machine_code}
                  onChange={(e) => setNewMachine({ ...newMachine, machine_code: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <select
                  value={newMachine.type}
                  onChange={(e) => setNewMachine({ ...newMachine, type: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                >
                  {['Washer', 'Dryer', 'Dry Cleaner', 'Steam Press', 'Folder'].map((tp) => (
                    <option key={tp} value={tp}>{tp}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  placeholder="Capacity (kg)"
                  value={newMachine.capacity_kg}
                  onChange={(e) => setNewMachine({ ...newMachine, capacity_kg: e.target.value })}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
                <button type="submit" className="loop-btn-primary py-2 text-xs flex items-center justify-center gap-1">
                  <Plus className="w-4 h-4" /> Add Machine
                </button>
              </div>
            </form>
          </div>
        )}

        {/* AUDIT LOGS TAB */}
        {tab === 'audit' && (
          <div className="loop-card overflow-hidden fade-in">
            <div className="p-5 bg-[#E8F3F2] border-b border-[#008080]/15 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Admin Audit Logs</h3>
                <p className="text-xs text-slate-600">Recent activity across orders, providers, and accounts</p>
              </div>
              <span className="text-xs font-bold text-[#008080]">{auditLogs.length} events</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">User</th>
                    <th className="px-5 py-3">Details</th>
                    <th className="px-5 py-3">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-3 font-mono font-bold text-slate-900">{log.action}</td>
                      <td className="px-5 py-3">{log.admin_name || 'System'}</td>
                      <td className="px-5 py-3 font-mono text-slate-600 max-w-md truncate">{JSON.stringify(log.details)}</td>
                      <td className="px-5 py-3 text-slate-500">
                        {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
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
    </div>
  );
}
