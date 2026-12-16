import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

const LoopContext = createContext();

export const useLoop = () => useContext(LoopContext);

export const ADMIN_PATH = import.meta.env.VITE_ADMIN_PATH || '/ll-portal-d2fb4179';
const ADMIN_GATE_KEY = import.meta.env.VITE_ADMIN_GATE_KEY || '';

export const LoopProvider = ({ children }) => {
  const API_BASE_URL =
    import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://localhost:5002');

  const [sessionToken, setSessionToken] = useState(() => localStorage.getItem('ll_session_token') || '');

  const [customer, setCustomer] = useState(() => {
    try {
      const saved = localStorage.getItem('ll_customer');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [addresses, setAddresses] = useState(() => {
    try {
      const saved = localStorage.getItem('ll_addresses');
      return saved
        ? JSON.parse(saved)
        : [{ id: 1, label: 'Home', full_address: '1501, Antilia house, dadar west, mumbai 400014', is_default: 1 }];
    } catch {
      return [{ id: 1, label: 'Home', full_address: '1501, Antilia house, dadar west, mumbai 400014', is_default: 1 }];
    }
  });

  const [adminUser, setAdminUser] = useState(() => {
    try {
      const saved = localStorage.getItem('ll_admin_user');
      const token = localStorage.getItem('ll_admin_token');
      return saved && token ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [providers, setProviders] = useState([]);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState(null);

  const [bookingDraft, setBookingDraft] = useState(() => {
    try {
      const saved = localStorage.getItem('ll_booking_draft');
      return saved
        ? JSON.parse(saved)
        : {
            provider_id: 1,
            provider_name: 'Quick Wash Laundry',
            items: [
              { name: 'Shirts', service: 'Wash & Iron', qty: 2, price: 30 },
              { name: 'Pants', service: 'Wash & Iron', qty: 2, price: 40 },
              { name: 'Dresses', service: 'Dry clean', qty: 4, price: 60 }
            ],
            schedule_date: 'Tomorrow (02 Oct)',
            schedule_slot: 'Afternoon (12 pm - 4 pm)',
            address: '1501, Antilia house, dadar west, mumbai 400014',
            discount_code: ''
          };
    } catch {
      return {
        provider_id: 1,
        provider_name: 'Quick Wash Laundry',
        items: [],
        schedule_date: 'Tomorrow',
        schedule_slot: 'Afternoon (12 pm - 4 pm)',
        address: '',
        discount_code: ''
      };
    }
  });

  const [socket, setSocket] = useState(null);
  const [authProviders, setAuthProviders] = useState({
    googleEnabled: Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID),
    googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
    emailOtpEnabled: true,
    emailDeliveryConfigured: false,
    smsDeliveryConfigured: false
  });

  // Initialize / validate AES-256-GCM browser session ID
  const ensureSession = useCallback(async () => {
    try {
      const existing = localStorage.getItem('ll_session_token') || '';
      const res = await fetch(`${API_BASE_URL}/api/auth/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(existing ? { 'X-Session-Id': existing } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.sessionToken) {
          localStorage.setItem('ll_session_token', data.sessionToken);
          setSessionToken(data.sessionToken);
          return data.sessionToken;
        }
      }
    } catch (err) {
      console.error('Session init error:', err);
    }
    return localStorage.getItem('ll_session_token') || '';
  }, [API_BASE_URL]);

  useEffect(() => {
    ensureSession();
    fetch(`${API_BASE_URL}/api/auth/providers`)
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) {
          setAuthProviders((prev) => ({
            ...cfg,
            googleClientId: cfg.googleClientId || prev.googleClientId,
            googleEnabled: Boolean(cfg.googleClientId || prev.googleClientId)
          }));
        }
      })
      .catch(() => {});
  }, [API_BASE_URL, ensureSession]);

  useEffect(() => {
    try {
      localStorage.setItem('ll_booking_draft', JSON.stringify(bookingDraft));
    } catch {
      // ignore
    }
  }, [bookingDraft]);

  const getCustomerHeaders = useCallback((extra = {}) => {
    const token = localStorage.getItem('ll_customer_token');
    const sid = localStorage.getItem('ll_session_token') || sessionToken;
    return {
      'Content-Type': 'application/json',
      ...(sid ? { 'X-Session-Id': sid } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra
    };
  }, [sessionToken]);

  const getAdminHeaders = useCallback(() => ({
    'Content-Type': 'application/json',
    'X-Admin-Gate': ADMIN_GATE_KEY,
    Authorization: `Bearer ${localStorage.getItem('ll_admin_token') || ''}`
  }), []);

  const fetchProviders = useCallback(async (search = '', category = '') => {
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (category) params.set('category', category);
      const res = await fetch(`${API_BASE_URL}/api/public/providers?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setProviders(data);
        if (!selectedProvider && data.length > 0) setSelectedProvider(data[0]);
      }
    } catch (err) {
      console.error('Fetch providers error:', err);
    }
  }, [API_BASE_URL, selectedProvider]);

  const fetchCustomerOrders = useCallback(async () => {
    try {
      const sid = localStorage.getItem('ll_session_token') || (await ensureSession());
      const token = localStorage.getItem('ll_customer_token');
      if (!sid && !token) return;
      const res = await fetch(`${API_BASE_URL}/api/public/orders`, {
        headers: {
          ...(sid ? { 'X-Session-Id': sid } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        setCustomerOrders(data);
      }
    } catch (err) {
      console.error('Fetch customer orders error:', err);
    }
  }, [API_BASE_URL, ensureSession]);

  useEffect(() => {
    fetchProviders();
    fetchCustomerOrders();
  }, [fetchProviders, fetchCustomerOrders]);

  useEffect(() => {
    const socketEnabled = import.meta.env.VITE_ENABLE_SOCKET !== 'false';
    if (!socketEnabled) {
      const interval = setInterval(() => {
        if (document.visibilityState === 'visible') fetchCustomerOrders();
      }, 25000);
      return () => clearInterval(interval);
    }
    const s = io(API_BASE_URL || window.location.origin);
    setSocket(s);
    s.on('status_update', () => fetchCustomerOrders());
    s.on('new_order', () => fetchCustomerOrders());
    return () => s.disconnect();
  }, [API_BASE_URL, fetchCustomerOrders]);

  const persistCustomerAuth = useCallback((data, welcomeMsg) => {
    localStorage.setItem('ll_customer_token', data.token);
    localStorage.setItem('ll_customer', JSON.stringify(data.user));
    if (data.sessionToken) {
      localStorage.setItem('ll_session_token', data.sessionToken);
      setSessionToken(data.sessionToken);
    }
    if (data.addresses?.length) {
      localStorage.setItem('ll_addresses', JSON.stringify(data.addresses));
      setAddresses(data.addresses);
    }
    setCustomer(data.user);
    toast.success(welcomeMsg || `Welcome, ${data.user.name}!`);
    fetchCustomerOrders();
    return data.user;
  }, [fetchCustomerOrders]);

  const customerLogin = async (identifier, password) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Login failed');
    return persistCustomerAuth(data, `Welcome back, ${data.user.name}!`);
  };

  const customerSignup = async (payload) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Signup failed');
    return persistCustomerAuth(data, 'Account created! Welcome to Laundry Loop.');
  };

  const googleCustomerLogin = async (credential) => {
    const sid = localStorage.getItem('ll_session_token') || (await ensureSession());
    const res = await fetch(`${API_BASE_URL}/api/auth/google`, {
      method: 'POST',
      headers: getCustomerHeaders({ 'X-Session-Id': sid }),
      body: JSON.stringify({ credential })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Google sign-in failed');
    return persistCustomerAuth(data, `Signed in as ${data.user.name}`);
  };

  const requestEmailOtp = async ({ email, name }) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/email-otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Failed to send verification code');
    return data;
  };

  const verifyEmailOtp = async ({ email, code, name, phone }) => {
    const sid = localStorage.getItem('ll_session_token') || (await ensureSession());
    const res = await fetch(`${API_BASE_URL}/api/auth/email-otp/verify`, {
      method: 'POST',
      headers: getCustomerHeaders({ 'X-Session-Id': sid }),
      body: JSON.stringify({ email, code, name, phone })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Verification failed');
    return persistCustomerAuth(data, `Welcome, ${data.user.name}!`);
  };

  const customerLogout = () => {
    localStorage.removeItem('ll_customer_token');
    localStorage.removeItem('ll_customer');
    setCustomer(null);
    toast.success('Logged out');
  };

  const createOrder = async (paymentMethod) => {
    const sid = localStorage.getItem('ll_session_token') || (await ensureSession());
    const res = await fetch(`${API_BASE_URL}/api/public/orders`, {
      method: 'POST',
      headers: getCustomerHeaders({ 'X-Session-Id': sid }),
      body: JSON.stringify({
        customer_name: bookingDraft.customer_name || customer?.name || 'Guest Customer',
        customer_email: bookingDraft.customer_email || customer?.email || '',
        phone: bookingDraft.phone || customer?.phone || '',
        provider_id: bookingDraft.provider_id,
        provider_name: bookingDraft.provider_name,
        items: bookingDraft.items,
        schedule_date: bookingDraft.schedule_date,
        schedule_slot: bookingDraft.schedule_slot,
        address: bookingDraft.address,
        discount_code: bookingDraft.discount_code,
        payment_method: paymentMethod
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Booking failed');
    await fetchCustomerOrders();
    const token = localStorage.getItem('ll_customer_token');
    if (token) {
      const profRes = await fetch(`${API_BASE_URL}/api/auth/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (profRes.ok) {
        const prof = await profRes.json();
        setCustomer(prof.user);
        localStorage.setItem('ll_customer', JSON.stringify(prof.user));
      }
    }
    return data.order;
  };

  const subscribePlan = async (planName) => {
    const token = localStorage.getItem('ll_customer_token');
    if (!token) throw new Error('Please login first to subscribe to a plan');
    const res = await fetch(`${API_BASE_URL}/api/auth/subscribe`, {
      method: 'POST',
      headers: getCustomerHeaders(),
      body: JSON.stringify({ plan_name: planName })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Subscription failed');
    const updated = { ...customer, subscription_plan: planName };
    setCustomer(updated);
    localStorage.setItem('ll_customer', JSON.stringify(updated));
    toast.success(`Subscribed to ${planName} Plan!`);
    return data;
  };

  const addAddress = async (label, fullAddress) => {
    const token = localStorage.getItem('ll_customer_token');
    if (token) {
      const res = await fetch(`${API_BASE_URL}/api/auth/addresses`, {
        method: 'POST',
        headers: getCustomerHeaders(),
        body: JSON.stringify({ label, full_address: fullAddress })
      });
      const data = await res.json();
      if (res.ok) {
        setAddresses(data.addresses);
        localStorage.setItem('ll_addresses', JSON.stringify(data.addresses));
        return data.addresses;
      }
    }
    const next = [{ id: Date.now(), label, full_address: fullAddress, is_default: 1 }, ...addresses];
    setAddresses(next);
    localStorage.setItem('ll_addresses', JSON.stringify(next));
    return next;
  };

  const updateCustomerProfile = async ({ name, phone, address, label }) => {
    const token = localStorage.getItem('ll_customer_token');
    if (!token) throw new Error('Please sign in to save personal details');
    const res = await fetch(`${API_BASE_URL}/api/auth/profile`, {
      method: 'PUT',
      headers: getCustomerHeaders(),
      body: JSON.stringify({ name, phone, address, label })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || 'Could not update personal details');
    setCustomer(data.user);
    localStorage.setItem('ll_customer', JSON.stringify(data.user));
    if (data.addresses) {
      setAddresses(data.addresses);
      localStorage.setItem('ll_addresses', JSON.stringify(data.addresses));
      if (data.addresses[0]?.full_address) {
        setBookingDraft((prev) => ({
          ...prev,
          address: data.addresses[0].full_address,
          customer_name: data.user.name,
          phone: data.user.phone
        }));
      }
    }
    toast.success('Personal details saved');
    return data;
  };

  // Hidden Encrypted Admin Login
  const adminLogin = async (email, password) => {
    const res = await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Gate': ADMIN_GATE_KEY
      },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Invalid credentials');
    localStorage.setItem('ll_admin_token', data.token);
    localStorage.setItem('ll_admin_user', JSON.stringify(data.user));
    setAdminUser(data.user);
    toast.success(`Signed in as ${data.user.name}`);
    return data.user;
  };

  const adminLogout = async () => {
    try {
      const token = localStorage.getItem('ll_admin_token');
      if (token) {
        await fetch(`${API_BASE_URL}/api${ADMIN_PATH}/logout`, {
          method: 'POST',
          headers: getAdminHeaders()
        });
      }
    } catch {
      // ignore
    }
    localStorage.removeItem('ll_admin_token');
    localStorage.removeItem('ll_admin_user');
    setAdminUser(null);
    toast.success('Signed out');
  };

  return (
    <LoopContext.Provider
      value={{
        API_BASE_URL,
        ADMIN_PATH,
        sessionToken,
        customer,
        addresses,
        providers,
        selectedProvider,
        setSelectedProvider,
        customerOrders,
        bookingDraft,
        setBookingDraft,
        socket,
        getCustomerHeaders,
        getAdminHeaders,
        fetchProviders,
        fetchCustomerOrders,
        customerLogin,
        customerSignup,
        googleCustomerLogin,
        requestEmailOtp,
        verifyEmailOtp,
        authProviders,
        customerLogout,
        createOrder,
        subscribePlan,
        addAddress,
        updateCustomerProfile,
        adminUser,
        adminLogin,
        adminLogout
      }}
    >
      {children}
    </LoopContext.Provider>
  );
};
