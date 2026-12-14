import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import LoopLogo from './LoopLogo';
import { Home, CalendarDays, MessageSquare, User } from 'lucide-react';

export default function CustomerShell({ children, hideBottomNav = false }) {
  const location = useLocation();

  const navItems = [
    { to: '/', label: 'Home', icon: Home, match: (p) => p === '/' || p.startsWith('/providers') },
    { to: '/bookings', label: 'Bookings', icon: CalendarDays, match: (p) => p.startsWith('/bookings') || p.startsWith('/track') || p.startsWith('/book') },
    { to: '/chat', label: 'Chat', icon: MessageSquare, match: (p) => p.startsWith('/chat') },
    { to: '/profile', label: 'Profile', icon: User, match: (p) => p.startsWith('/profile') || p.startsWith('/subscriptions') || p.startsWith('/login') || p.startsWith('/signup') }
  ];

  return (
    <div className="min-h-screen loop-mint-aura flex flex-col">
      {/* Desktop Top Header */}
      <header className="hidden md:block sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#008080]/15">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/">
            <LoopLogo size="sm" />
          </Link>
          <nav className="flex items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.match(location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all ${
                    active
                      ? 'bg-[#E6F3F2] text-[#008080]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main App Container */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-10">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar matching Design System */}
      {!hideBottomNav && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-[#008080]/15 px-4 py-2 shadow-[0_-4px_20px_rgba(0,128,128,0.06)]">
          <div className="max-w-md mx-auto grid grid-cols-4 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.match(location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                    active ? 'text-[#008080] font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className={`w-5 h-5 mb-0.5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                  <span className="text-[11px]">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
