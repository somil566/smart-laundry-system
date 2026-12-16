import React, { useState, useEffect, useCallback } from 'react';
import { useLoop } from '../context/LoopContext';
import CustomerShell from './CustomerShell';
import { Send, MessageSquare } from 'lucide-react';

export default function CustomerChat() {
  const { API_BASE_URL, customer, customerOrders, socket, getCustomerHeaders } = useLoop();
  const activeOrderId = customerOrders[0]?.id || '';
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');

  const fetchMessages = useCallback(async () => {
    const res = await fetch(`${API_BASE_URL}/api/messages`, {
      headers: getCustomerHeaders()
    });
    if (res.ok) {
      const data = await res.json();
      setMessages(data);
    }
  }, [API_BASE_URL, getCustomerHeaders]);

  useEffect(() => {
    fetchMessages();
    if (!socket) {
      const interval = setInterval(() => {
        if (document.visibilityState === 'visible') fetchMessages();
      }, 10000);
      return () => clearInterval(interval);
    }
    const onMsg = (msg) => {
      if (msg.order_id && activeOrderId && msg.order_id === activeOrderId) {
        setMessages((prev) => [...prev, msg]);
      } else if (!msg.session_id) {
        fetchMessages();
      }
    };
    socket.on('new_message', onMsg);
    return () => socket.off('new_message', onMsg);
  }, [socket, fetchMessages, activeOrderId]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await fetch(`${API_BASE_URL}/api/messages`, {
      method: 'POST',
      headers: getCustomerHeaders(),
      body: JSON.stringify({
        order_id: activeOrderId,
        customer_name: customer?.name || 'Guest Customer',
        customer_phone: customer?.phone || '',
        sender_role: 'customer',
        text
      })
    });
    if (res.ok) {
      const saved = await res.json();
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
    }
    setText('');
  };

  return (
    <CustomerShell>
      <div className="max-w-xl mx-auto loop-card overflow-hidden flex flex-col h-[75vh] fade-in">
        <div className="p-4 border-b border-slate-100 bg-[#E8F3F2] flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#008080] text-white flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Service Provider Chat</h1>
            <p className="text-xs text-slate-600">
              {activeOrderId ? `Session chat for Order #${activeOrderId}` : 'Private session messaging'}
            </p>
          </div>
        </div>

        <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-[#F8F9FA]">
          {messages.map((m) => {
            const isCust = m.sender_role === 'customer';
            return (
              <div key={m.id} className={`flex ${isCust ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                    isCust
                      ? 'bg-[#008080] text-white rounded-br-xs'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                  }`}
                >
                  <p>{m.text}</p>
                  <span className={`block text-[10px] mt-1 ${isCust ? 'text-white/75' : 'text-slate-400'}`}>
                    {isCust ? 'You' : 'Laundry Provider'} {m.order_id ? `• #${m.order_id}` : ''}
                  </span>
                </div>
              </div>
            );
          })}
          {messages.length === 0 && (
            <div className="py-12 text-center text-xs text-slate-400">
              Start a private conversation with your laundry service provider.
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message your laundry partner..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#008080]"
          />
          <button type="submit" className="loop-btn-primary px-4 py-2.5 flex items-center gap-1.5 text-xs">
            <Send className="w-4 h-4" /> Send
          </button>
        </form>
      </div>
    </CustomerShell>
  );
}
