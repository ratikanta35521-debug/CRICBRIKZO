import React from 'react';

interface TeamBadgeProps {
  shortName: string;
  badgeColor: string;
  flagCode?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamBadge: React.FC<TeamBadgeProps> = ({
  shortName,
  badgeColor,
  flagCode,
  size = 'md',
}) => {
  const code = (flagCode || shortName).slice(0, 3).toUpperCase();
  const dims =
    size === 'sm'
      ? 'w-6 h-5 text-[10px] rounded'
      : size === 'lg'
        ? 'w-10 h-8 text-xs rounded-md'
        : 'w-8 h-6 text-[11px] rounded';

  // Custom flag stripe accents for key nations while keeping clean monogram fallback for clubs/local teams
  if (code === 'IND') {
    return (
      <span
        className={`${dims} relative inline-flex items-center justify-center font-display font-bold tracking-tight text-white overflow-hidden shrink-0 border border-black/10`}
        style={{ background: 'linear-gradient(180deg, #FF9933 0% 30%, #FFFFFF 30% 70%, #138808 70% 100%)' }}
        aria-label={shortName}
      >
        <span className="px-1 rounded-sm bg-[#0A256C]/90 text-white text-[9px] leading-none py-0.5">
          IND
        </span>
      </span>
    );
  }

  if (code === 'AUS') {
    return (
      <span
        className={`${dims} inline-flex items-center justify-center font-display font-bold tracking-tight text-[#FFCD00] shrink-0 border border-black/10`}
        style={{ backgroundColor: '#002B7F' }}
        aria-label={shortName}
      >
        AUS
      </span>
    );
  }

  return (
    <span
      className={`${dims} inline-flex items-center justify-center font-display font-bold tracking-tight text-white shrink-0 border border-black/10`}
      style={{ backgroundColor: badgeColor || '#009270' }}
      aria-label={shortName}
    >
      {code}
    </span>
  );
};
