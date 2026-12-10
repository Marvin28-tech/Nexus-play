import React, { useState, useEffect, useCallback } from 'react';
import { Mail, Phone, MapPin, Clock, Send, CheckCircle2, MessageSquare } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCmsContent } from '../context/CmsContext';
import { api } from '../api/axiosClient';
import { formatArenaDateTime } from '../utils/arenaTime';
import { SupportTicket, TicketStatus } from '../types';

const STATUS_BADGE: Record<TicketStatus, string> = {
  OPEN: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  IN_PROGRESS: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  RESOLVED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
};

export const ContactPage: React.FC = () => {
  const { user } = useAuth();
  const { cms } = useCmsContent();
  const info = cms.siteInfo;
  const [name, setName] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [topic, setTopic] = useState('Booking & Time Slots');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);

  const loadMyTickets = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.get<SupportTicket[]>('/support/tickets/my');
      setMyTickets(res.data);
    } catch {
      // Ignore if unauthenticated
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      if (!name) setName(user.username);
      if (!email) setEmail(user.email);
      loadMyTickets();
    }
  }, [user, loadMyTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedCode(null);
    setSubmitting(true);
    try {
      const { data } = await api.post<SupportTicket>('/support/tickets', {
        name,
        email,
        topic,
        message,
      });
      setSubmittedCode(data.ticketCode);
      setMessage('');
      if (user) {
        loadMyTickets();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not submit support ticket';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)]">

      <div className="relative z-10 max-w-5xl mx-auto px-4 pt-8 sm:pt-10 pb-14">
        <div className="mb-8 rounded-2xl border border-[#DCE5F2] bg-[#F4F7FC] p-5 shadow-xl w-full sm:w-fit">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Contact & Support</h1>
          <p className="text-sm text-slate-700 mt-1">
            Have any queries about bookings, NexusPass memberships, or group events? Reach out anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
          <a
            href={`mailto:${info.email}`}
            className="rounded-2xl border border-[#DCE5F2] bg-white p-5 shadow-xl hover:border-indigo-500/50 transition"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-3">
              <Mail className="w-5 h-5 text-indigo-600" />
            </div>
            <div className="text-xs uppercase tracking-wider text-slate-500">Email Support</div>
            <div className="text-base font-bold text-slate-900 mt-1">{info.email}</div>
            <div className="text-xs text-slate-500 mt-1">{info.supportHint}</div>
          </a>

          <a
            href={`tel:${info.phone.replace(/\s+/g, '')}`}
            className="rounded-2xl border border-[#DCE5F2] bg-white p-5 shadow-xl hover:border-emerald-500/50 transition"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-3">
              <Phone className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-xs uppercase tracking-wider text-slate-500">Arena Desk</div>
            <div className="text-base font-bold text-slate-900 mt-1">{info.phone}</div>
            <div className="text-xs text-slate-500 mt-1">Call or WhatsApp for quick help</div>
          </a>

          <div className="rounded-2xl border border-[#DCE5F2] bg-white p-5 shadow-xl">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-3">
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-xs uppercase tracking-wider text-slate-500">Lounge Hours</div>
            <div className="text-base font-bold text-slate-900 mt-1">{info.hours}</div>
            <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              {info.address}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 sm:p-8 shadow-xl">
        <h2 className="text-xl font-bold text-slate-900 mb-1">Send Us a Query</h2>
        <p className="text-xs text-slate-500 mb-5">
          Fill out the form below or email us directly at{' '}
          <a href={`mailto:${info.email}`} className="text-indigo-600 hover:underline">
            {info.email}
          </a>
          .
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Your Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Enter your name"
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Your Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Query Topic</label>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option>Booking & Time Slots</option>
              <option>NexusPass Membership</option>
              <option>NexusWallet & Payments</option>
              <option>Group / Party Booth Reservation</option>
              <option>Other Query</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Message</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              placeholder="Tell us how we can help..."
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {submittedCode && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Ticket <strong className="font-mono text-slate-900">{submittedCode}</strong> created! Our
                arena team will review it shortly.
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold text-white transition"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>
        </div>

        {user && myTickets.length > 0 && (
          <div className="mt-6 rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-bold text-slate-900">My Support Tickets ({myTickets.length})</h2>
            </div>
            <div className="space-y-3">
              {myTickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#EEF3FB] text-indigo-700">
                        {t.ticketCode}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">{t.topic}</span>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        STATUS_BADGE[t.status]
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">{t.message}</p>
                  {t.adminReply && (
                    <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-700">
                      <strong className="text-indigo-700">Arena Staff Reply:</strong> {t.adminReply}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Submitted {formatArenaDateTime(t.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
