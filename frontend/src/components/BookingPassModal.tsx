import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { X, Copy, Check, Ticket, Calendar, Users, Clock } from 'lucide-react';
import { Booking } from '../types';
import { formatArenaDateTime } from '../utils/arenaTime';

interface BookingPassModalProps {
  booking: Booking;
  onClose: () => void;
}

export const BookingPassModal: React.FC<BookingPassModalProps> = ({ booking, onClose }) => {
  const [copied, setCopied] = useState(false);

  const passCode = booking.checkInCode || `NX-${String(booking.id).padStart(4, '0')}`;
  const qrPayload = `NEXUSPLAY:${passCode}:${booking.stationCode}`;
  const imgSrc =
    booking.stationImageUrl ||
    (booking.stationType === 'PC'
      ? '/images/stations/pc-01.jpg'
      : booking.stationType === 'PS5'
      ? '/images/stations/ps5-01.jpg'
      : '/images/stations/vr-01.jpg');

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(passCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden rounded-2xl border border-[#CBD7EA] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-24 shrink-0 bg-[#F4F7FC]">
          <img src={imgSrc} alt={booking.stationName} className="h-full w-full object-cover opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent" />
          <div className="absolute top-3 left-4 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600/95 text-white text-[11px] font-bold tracking-wider uppercase shadow">
            <Ticket className="w-3.5 h-3.5" />
            NexusPlay Entry Pass
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry pass"
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#F4F7FC] text-slate-700 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 pt-3">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <div className="text-xs font-bold text-indigo-600">
                {booking.stationCode} • {booking.stationType}
              </div>
              <h2 className="text-xl font-bold text-slate-900">{booking.stationName}</h2>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold border border-indigo-500/40 bg-indigo-500/15 text-indigo-700">
              {booking.status}
            </span>
          </div>

          {/* Perforated ticket divider */}
          <div className="relative my-4 border-t border-dashed border-[#CBD7EA]" />

          {/* QR Code Box */}
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[#F4F7FC] border border-[#DCE5F2] p-5">
            <div className="p-3 rounded-xl bg-white shadow-lg">
              <QRCodeSVG value={qrPayload} size={160} level="M" />
            </div>

            <div className="mt-4 text-[11px] uppercase tracking-wider text-slate-500">
              Check-In Pass Code
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono text-2xl font-extrabold tracking-widest text-slate-900">
                {passCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="p-1.5 rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] hover:bg-indigo-100 text-slate-700"
                title="Copy pass code"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 text-center">
              Show this QR code or pass code at the NexusPlay desk to check in.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-700">
            <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3">
              <div className="flex items-center gap-1 text-slate-500 mb-0.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                Start Time
              </div>
              <div className="font-semibold text-slate-900">
                {formatArenaDateTime(booking.startTime)}
              </div>
            </div>
            <div className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3">
              <div className="flex items-center gap-1 text-slate-500 mb-0.5">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                Duration & Players
              </div>
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <span>{booking.durationMinutes} mins</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-indigo-600" />
                  {booking.playerCount ?? 1}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
