import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api/axiosClient';
import { User } from '../types';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              width?: number;
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  mode: 'signin' | 'signup';
  onSuccess: (token: string, user: User) => void;
  onError: (msg: string) => void;
}

interface GoogleConfig {
  configured: boolean;
  clientId: string;
}

function loadGoogleScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.google?.accounts?.id) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  mode,
  onSuccess,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [config, setConfig] = useState<GoogleConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    api
      .get<GoogleConfig>('/auth/google/config')
      .then((res) => {
        if (!cancelled) setConfig(res.data);
      })
      .catch(() => {
        if (!cancelled) setConfig({ configured: false, clientId: '' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!config?.configured || !config.clientId || !containerRef.current) {
      return;
    }

    let active = true;
    loadGoogleScript().then((loaded) => {
      if (!active || !loaded || !window.google?.accounts?.id || !containerRef.current) {
        return;
      }
      containerRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: config.clientId,
        callback: async (response) => {
          if (!response.credential) {
            onErrorRef.current('Google sign-in did not return a credential.');
            return;
          }
          setBusy(true);
          try {
            const { data } = await api.post<{ token: string; user: User }>('/auth/google', {
              credential: response.credential,
            });
            onSuccessRef.current(data.token, data.user);
          } catch (err: unknown) {
            const msg =
              (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
              'Google sign-in failed';
            onErrorRef.current(msg);
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        shape: 'rectangular',
      });
    });

    return () => {
      active = false;
    };
  }, [config, mode]);

  return (
    <div className="space-y-2.5">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-slate-800" />
        <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">or</span>
        <div className="flex-grow border-t border-slate-800" />
      </div>

      {config?.configured ? (
        <div className="flex flex-col items-center">
          <div ref={containerRef} className={busy ? 'opacity-50 pointer-events-none' : ''} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            onError(
              'Google Sign-In requires GOOGLE_CLIENT_ID to be set on the backend (Google Cloud OAuth Web Client ID).'
            )
          }
          className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-sm font-medium text-slate-200 transition"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          <span>{mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}</span>
        </button>
      )}
    </div>
  );
};
