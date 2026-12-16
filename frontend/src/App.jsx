import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { LoopProvider, useLoop, ADMIN_PATH } from './context/LoopContext';

import { WelcomeSplash, CustomerSignup, CustomerLogin } from './components/SplashAndAuth';
import CustomerDashboard from './components/CustomerDashboard';
import { ProviderList, ProviderDetails } from './components/ProviderDiscovery';
import {
  BookServiceSchedule,
  OrderSummaryStep,
  PaymentStep,
  BookingSuccess
} from './components/BookingFlow';
import { LiveTracking, OrderHistory } from './components/TrackingAndHistory';
import CustomerChat from './components/CustomerChat';
import { UserProfile, Subscriptions, CompleteProfile } from './components/ProfileAndPlans';
import { AdminLogin, AdminDashboard } from './components/AdminSuite';

function AdminGuard({ children }) {
  const { adminUser } = useLoop();
  if (!adminUser) return <Navigate to={`${ADMIN_PATH}/login`} replace />;
  return children;
}

export default function App() {
  return (
    <LoopProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3200,
          style: {
            background: '#FFFFFF',
            color: '#0F172A',
            border: '1px solid rgba(0, 128, 128, 0.25)',
            borderRadius: '14px',
            fontSize: '13px',
            fontWeight: '600'
          }
        }}
      />
      <BrowserRouter>
        <Routes>
          {/* Customer / Resident User Journey */}
          <Route path="/" element={<CustomerDashboard />} />
          <Route path="/welcome" element={<WelcomeSplash />} />
          <Route path="/signup" element={<CustomerSignup />} />
          <Route path="/login" element={<CustomerLogin />} />

          <Route path="/providers" element={<ProviderList />} />
          <Route path="/providers/:id" element={<ProviderDetails />} />

          <Route path="/book" element={<BookServiceSchedule />} />
          <Route path="/book/summary" element={<OrderSummaryStep />} />
          <Route path="/book/payment" element={<PaymentStep />} />
          <Route path="/book/success" element={<BookingSuccess />} />

          <Route path="/bookings" element={<OrderHistory />} />
          <Route path="/track/:id" element={<LiveTracking />} />
          <Route path="/chat" element={<CustomerChat />} />
          <Route path="/profile" element={<UserProfile />} />
          <Route path="/complete-profile" element={<CompleteProfile />} />
          <Route path="/subscriptions" element={<Subscriptions />} />

          {/* Hidden Encrypted Admin Portal (only accessible via secret ADMIN_PATH) */}
          <Route path={`${ADMIN_PATH}/login`} element={<AdminLogin />} />
          <Route
            path={ADMIN_PATH}
            element={
              <AdminGuard>
                <AdminDashboard />
              </AdminGuard>
            }
          />

          {/* Any unknown route (including /admin or /admin/login) silently redirects to / */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </LoopProvider>
  );
}
