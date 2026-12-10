import React from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Mail, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCmsContent } from '../context/CmsContext';

export const Footer: React.FC = () => {
  const { user } = useAuth();
  const { cms } = useCmsContent();
  const info = cms.siteInfo;

  return (
    <footer className="relative z-10 border-t border-[#DCE5F2] bg-white/90 backdrop-blur text-slate-600">
      <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 text-slate-900 font-semibold">
          <Gamepad2 className="w-4 h-4 text-indigo-600" />
          <span>{info.brandTagline}</span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-500 font-normal">{info.footerZonesLabel}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <span>Any queries? Contact us:</span>
          <a
            href={`mailto:${info.email}`}
            className="inline-flex items-center gap-1.5 text-indigo-600 hover:text-indigo-700 font-medium"
          >
            <Mail className="w-3.5 h-3.5" />
            {info.email}
          </a>
          <a
            href={`tel:${info.phone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 font-medium"
          >
            <Phone className="w-3.5 h-3.5" />
            {info.phone}
          </a>
          {user && (
            <Link
              to="/contact"
              className="px-2.5 py-1 rounded-lg border border-[#DCE5F2] bg-[#F4F7FC] hover:border-indigo-400 text-slate-700 font-medium transition"
            >
              Contact Page
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
};
