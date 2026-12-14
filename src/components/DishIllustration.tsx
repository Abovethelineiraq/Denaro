import React from 'react';

interface DishIllustrationProps {
  illustrationKey?: 'lamb_sausages' | 'cheese_rolls' | 'che_kofta';
  title: string;
}

export const DishIllustration: React.FC<DishIllustrationProps> = ({
  illustrationKey,
  title,
}) => {
  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#F3EFE6] via-[#EAE3D5] to-[#E1D7C4] p-6 text-[#141210]"
      role="img"
      aria-label={title}
    >
      <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#B08D57]/25" />

      {illustrationKey === 'lamb_sausages' && (
        <svg viewBox="0 0 180 120" className="h-28 w-40 text-[#141210]" fill="none" aria-hidden="true">
          <ellipse cx="90" cy="68" rx="64" ry="34" stroke="#B08D57" strokeWidth="1.5" fill="#FAF9F6" />
          <ellipse cx="90" cy="68" rx="52" ry="25" stroke="#141210" strokeOpacity="0.15" strokeWidth="1" />
          <path d="M55 62 C68 54, 84 56, 95 64" stroke="#7A3E2A" strokeWidth="9" strokeLinecap="round" />
          <path d="M84 74 C98 66, 114 68, 126 75" stroke="#6E3523" strokeWidth="9" strokeLinecap="round" />
          <path d="M62 76 C73 70, 86 72, 96 78" stroke="#8C4A32" strokeWidth="8" strokeLinecap="round" />
          <circle cx="72" cy="54" r="2.2" fill="#B08D57" />
          <circle cx="110" cy="60" r="2.2" fill="#B08D57" />
          <circle cx="92" cy="82" r="2" fill="#3F6212" />
        </svg>
      )}

      {illustrationKey === 'cheese_rolls' && (
        <svg viewBox="0 0 180 120" className="h-28 w-40 text-[#141210]" fill="none" aria-hidden="true">
          <ellipse cx="90" cy="68" rx="64" ry="34" stroke="#B08D57" strokeWidth="1.5" fill="#FAF9F6" />
          <rect x="48" y="54" width="54" height="14" rx="7" transform="rotate(-12 75 61)" fill="#D4A359" stroke="#8C6B3A" strokeWidth="1.5" />
          <rect x="64" y="66" width="56" height="14" rx="7" transform="rotate(8 92 73)" fill="#DFB26B" stroke="#8C6B3A" strokeWidth="1.5" />
          <rect x="76" y="48" width="50" height="13" rx="6.5" transform="rotate(16 101 54)" fill="#C9964B" stroke="#8C6B3A" strokeWidth="1.5" />
          <circle cx="62" cy="80" r="2.5" fill="#3F6212" />
          <circle cx="122" cy="72" r="2" fill="#3F6212" />
        </svg>
      )}

      {illustrationKey === 'che_kofta' && (
        <svg viewBox="0 0 180 120" className="h-28 w-40 text-[#141210]" fill="none" aria-hidden="true">
          <ellipse cx="90" cy="68" rx="64" ry="34" stroke="#B08D57" strokeWidth="1.5" fill="#FAF9F6" />
          <path d="M46 72 C56 54, 124 54, 134 72" stroke="#4D7C0F" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.65" />
          <ellipse cx="64" cy="68" rx="11" ry="7" transform="rotate(-18 64 68)" fill="#8A3B28" />
          <ellipse cx="83" cy="65" rx="11" ry="7" transform="rotate(-12 83 65)" fill="#7A3222" />
          <ellipse cx="102" cy="66" rx="11" ry="7" transform="rotate(10 102 66)" fill="#8A3B28" />
          <ellipse cx="119" cy="70" rx="10" ry="6.5" transform="rotate(20 119 70)" fill="#7A3222" />
          <circle cx="90" cy="52" r="2.2" fill="#991B1B" />
          <circle cx="74" cy="79" r="2" fill="#991B1B" />
          <circle cx="108" cy="80" r="2" fill="#991B1B" />
        </svg>
      )}

      {!illustrationKey && (
        <svg viewBox="0 0 180 120" className="h-28 w-40" fill="none" aria-hidden="true">
          <circle cx="90" cy="60" r="38" stroke="#B08D57" strokeWidth="1.5" fill="#FAF9F6" />
          <circle cx="90" cy="60" r="28" stroke="#141210" strokeOpacity="0.15" strokeWidth="1" />
        </svg>
      )}

      <span className="mt-1 font-display text-sm font-semibold tracking-wide text-[#574C3F]">
        Denaro Kitchen Craft
      </span>
    </div>
  );
};
