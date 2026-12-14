import React, { useState } from 'react';
import { Star } from 'lucide-react';
import type { Language } from '../shared/types';
import { getCopy } from '../i18n/translations';

interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
  labelPrefix: string;
  language: Language;
  size?: 'md' | 'lg';
}

export const StarRatingInput: React.FC<StarRatingInputProps> = ({
  value,
  onChange,
  labelPrefix,
  language,
  size = 'md',
}) => {
  const [hovered, setHovered] = useState<number>(0);
  const copy = getCopy(language);
  const displayValue = hovered || value;
  const ratingText = displayValue > 0 ? copy.ratingLabels[displayValue] : '';

  const btnSize = size === 'lg' ? 'min-h-[48px] min-w-[48px]' : 'min-h-[44px] min-w-[44px]';
  const iconSize = size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className="inline-flex items-center gap-1"
        role="radiogroup"
        aria-label={labelPrefix}
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= displayValue;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${labelPrefix}: ${star} / 5`}
              onMouseEnter={() => setHovered(star)}
              onClick={() => onChange(star)}
              className={`flex items-center justify-center rounded-lg border transition-colors ${btnSize} ${
                active
                  ? 'border-[#B08D57]/60 bg-[#FAF6EE] text-[#B08D57]'
                  : 'border-[#E6E0D6] bg-white text-[#B5ABA0] hover:border-[#B08D57]/40 hover:text-[#8C6B3A]'
              } focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B08D57]`}
            >
              <Star
                className={`${iconSize} transition-transform ${
                  active ? 'fill-[#B08D57] text-[#B08D57]' : 'text-current'
                }`}
              />
            </button>
          );
        })}
      </div>
      {ratingText && (
        <span className="text-xs font-medium text-[#8C6B3A] tabular-nums">{ratingText}</span>
      )}
    </div>
  );
};
