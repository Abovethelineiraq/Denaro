import React from 'react';
import type { Language } from '../shared/types';
import { getCopy } from '../i18n/translations';

export type ActiveRoute = 'guest' | 'owner';
export type OwnerTab = 'overview' | 'suggestions' | 'evaluations' | 'external' | 'sheets';

interface TopBarProps {
  route: ActiveRoute;
  language: Language;
  onToggleLanguage: () => void;
  onNavigateRoute: (route: ActiveRoute) => void;
  ownerAuthenticated?: boolean;
  ownerTab?: OwnerTab;
  onSelectOwnerTab?: (tab: OwnerTab) => void;
  onLockOwner?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  route,
  language,
  onToggleLanguage,
  onNavigateRoute,
  ownerAuthenticated,
  ownerTab,
  onSelectOwnerTab,
  onLockOwner,
}) => {
  const copy = getCopy(language);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E0D6] bg-[#FAF9F6]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="./"
          onClick={(e) => {
            e.preventDefault();
            onNavigateRoute('guest');
          }}
          className="font-display text-2xl font-semibold tracking-tight text-[#141210] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B08D57]"
        >
          {copy.brand}
        </a>

        {/* Zone 2: Concise single-line nav links (Owner link intentionally hidden from guest top bar) */}
        {route === 'guest' ? (
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#574C3F]"
            aria-label="Primary"
          >
            <a
              href="#tasting-menu"
              className="hover:text-[#141210] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navMenu}
            </a>
            <a
              href="#overall-rating"
              className="hover:text-[#141210] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navOverall}
            </a>
            <a
              href="#suggestions"
              className="hover:text-[#141210] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navSuggestions}
            </a>
          </nav>
        ) : (
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#574C3F]"
            aria-label="Owner Navigation"
          >
            {ownerAuthenticated && onSelectOwnerTab ? (
              <>
                {(
                  [
                    { key: 'overview', label: copy.owner.tabOverview },
                    { key: 'suggestions', label: copy.owner.tabSuggestions },
                    { key: 'evaluations', label: copy.owner.tabEvaluations },
                    { key: 'external', label: copy.owner.tabExternal },
                    { key: 'sheets', label: copy.owner.tabSheets },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => onSelectOwnerTab(tab.key)}
                    className={`transition-colors whitespace-nowrap shrink-0 hover:text-[#141210] ${
                      ownerTab === tab.key
                        ? 'text-[#141210] underline underline-offset-4 font-semibold'
                        : ''
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </>
            ) : (
              <a
                href="./"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateRoute('guest');
                }}
                className="hover:text-[#141210] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {copy.navGuest}
              </a>
            )}
          </nav>
        )}

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {route === 'owner' && ownerAuthenticated && onLockOwner ? (
            <button
              type="button"
              onClick={onLockOwner}
              className="rounded-lg bg-[#141210] px-4 py-2 text-xs font-medium text-[#FAF9F6] transition-colors hover:bg-[#2C2722] whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {copy.owner.lockButton}
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleLanguage}
              className="rounded-lg bg-[#141210] px-4 py-2 text-xs font-medium text-[#FAF9F6] transition-colors hover:bg-[#2C2722] whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {copy.switchLang}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
