import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import type { Language, OwnerStatusResponse } from '../shared/types';
import {
  claimStaticOwnerPassword,
  isNonBackendResponse,
  loginStaticOwnerPassword,
} from '../shared/staticFallback';
import { getCopy } from '../i18n/translations';

interface OwnerAuthGateProps {
  language: Language;
  status: OwnerStatusResponse;
  staticMode?: boolean;
  onAuthenticated: (token: string) => void;
  onBackToGuest: () => void;
}

export const OwnerAuthGate: React.FC<OwnerAuthGateProps> = ({
  language,
  status,
  staticMode = false,
  onAuthenticated,
  onBackToGuest,
}) => {
  const copy = getCopy(language);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isClaimMode = !status.hasPassword && !status.configuredViaEnv;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.trim().length < 6) {
      setError(
        language === 'ar'
          ? 'يجب أن تكون كلمة السر ٦ أحرف على الأقل.'
          : 'Password must be at least 6 characters.',
      );
      return;
    }

    if (isClaimMode && password !== confirmPassword) {
      setError(
        language === 'ar' ? 'كلمتا السر غير متطابقتين.' : 'Passwords do not match.',
      );
      return;
    }

    setLoading(true);
    try {
      if (staticMode) {
        const res = isClaimMode
          ? await claimStaticOwnerPassword(password)
          : await loginStaticOwnerPassword(password);
        if (!res.token) {
          setError(res.error || 'Authentication failed.');
          return;
        }
        onAuthenticated(res.token);
        return;
      }

      const endpoint = isClaimMode ? '/api/owner/claim' : '/api/owner/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (isNonBackendResponse(res)) {
        const fallback = isClaimMode
          ? await claimStaticOwnerPassword(password)
          : await loginStaticOwnerPassword(password);
        if (!fallback.token) {
          setError(fallback.error || 'Authentication failed.');
          return;
        }
        onAuthenticated(fallback.token);
        return;
      }
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Network error authenticating owner session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg px-4 py-16 sm:px-8">
      <section className="rounded-2xl border border-[#E6E0D6] bg-white p-8 sm:p-10">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-[#141210] text-[#FAF9F6]">
          <Lock className="h-5 w-5" />
        </div>

        <p className="text-xs font-medium tracking-wide text-[#8C6B3A]">{copy.heroKicker}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#141210]">
          {isClaimMode ? copy.owner.claimTitle : copy.owner.loginTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#574C3F]">
          {isClaimMode ? copy.owner.claimSubtitle : copy.owner.loginSubtitle}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="owner-password"
              className="block text-xs font-semibold text-[#141210]"
            >
              {copy.owner.passwordLabel}
            </label>
            <input
              id="owner-password"
              type="password"
              autoComplete={isClaimMode ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 text-sm text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
            />
          </div>

          {isClaimMode && (
            <div>
              <label
                htmlFor="owner-password-confirm"
                className="block text-xs font-semibold text-[#141210]"
              >
                {copy.owner.confirmPasswordLabel}
              </label>
              <input
                id="owner-password-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-[#D4CBC0] bg-[#FAF9F6] px-4 text-sm text-[#141210] focus:border-[#B08D57] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-lg bg-[#141210] px-5 py-3 text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-[#2C2722] disabled:opacity-60 min-h-[44px] whitespace-nowrap"
            >
              {loading
                ? '...'
                : isClaimMode
                  ? copy.owner.claimCta
                  : copy.owner.loginCta}
            </button>
            <button
              type="button"
              onClick={onBackToGuest}
              className="rounded-lg border border-[#D4CBC0] bg-white px-4 py-3 text-xs font-medium text-[#574C3F] hover:border-[#141210] hover:text-[#141210] min-h-[44px] whitespace-nowrap"
            >
              {copy.navGuest}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
};
