import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, ArrowRight, X } from 'lucide-react';
import { useCmsContent } from '../context/CmsContext';

export const AnnouncementBanner: React.FC = () => {
  const { cms } = useCmsContent();
  const [dismissed, setDismissed] = useState(false);
  const ann = cms.announcement;

  if (!ann.enabled || !ann.message.trim() || dismissed) return null;

  const toneClasses =
    ann.tone === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-700'
      : ann.tone === 'amber'
      ? 'bg-amber-500 text-slate-950 border-amber-600'
      : 'bg-indigo-600 text-white border-indigo-700';

  const badgeClasses =
    ann.tone === 'amber'
      ? 'bg-slate-950/15 text-slate-950 border-slate-950/20'
      : 'bg-white/20 text-white border-white/25';

  return (
    <div className={`relative z-40 border-b px-3 sm:px-4 py-2 text-xs sm:text-sm ${toneClasses}`}>
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {ann.badge.trim() && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wide shrink-0 ${badgeClasses}`}
            >
              <Megaphone className="w-3 h-3" />
              {ann.badge}
            </span>
          )}
          <span className="font-medium truncate">{ann.message}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {ann.ctaLabel.trim() && ann.ctaPath.trim() && (
            <Link
              to={ann.ctaPath}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                ann.tone === 'amber'
                  ? 'bg-slate-950 text-white hover:bg-slate-800'
                  : 'bg-white text-indigo-700 hover:bg-indigo-50'
              }`}
            >
              {ann.ctaLabel}
              <ArrowRight className="w-3 h-3" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss announcement"
            className="p-1 rounded-md opacity-80 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
