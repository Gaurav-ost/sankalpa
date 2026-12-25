export type EmptyArtVariant =
  | 'pulse'
  | 'tasks'
  | 'domains'
  | 'schedule'
  | 'trackers'
  | 'horizon'
  | 'search';

interface EmptyStateArtProps {
  readonly variant: EmptyArtVariant;
  readonly size?: number | undefined;
}

export function EmptyStateArt({ variant, size = 36 }: EmptyStateArtProps) {
  const strokePrimary = 'var(--text-muted)';
  const strokeAccent = 'var(--accent)';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0 opacity-85"
    >
      {variant === 'pulse' ? (
        <>
          <line x1="4" y1="24" x2="32" y2="24" stroke={strokePrimary} strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.45" />
          <path
            d="M4 20 H10 L13.5 11 L18 25 L21.5 16 L24.5 20 H32"
            pathLength={1}
            stroke={strokeAccent}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="editorial-line-draw"
          />
        </>
      ) : variant === 'tasks' ? (
        <>
          <rect x="6" y="7" width="24" height="22" rx="4" stroke={strokePrimary} strokeWidth="1.25" strokeOpacity="0.6" />
          <circle cx="12.5" cy="14.5" r="2.25" stroke={strokeAccent} strokeWidth="1.4" />
          <line x1="17.5" y1="14.5" x2="25" y2="14.5" stroke={strokePrimary} strokeWidth="1.25" strokeLinecap="round" />
          <circle cx="12.5" cy="21.5" r="2.25" stroke={strokePrimary} strokeWidth="1.25" strokeOpacity="0.55" />
          <line x1="17.5" y1="21.5" x2="23" y2="21.5" stroke={strokePrimary} strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.55" />
        </>
      ) : variant === 'domains' ? (
        <>
          <path
            d="M18 6 L30 12.5 L18 19 L6 12.5 Z"
            stroke={strokeAccent}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 18.5 L18 25 L30 18.5"
            stroke={strokePrimary}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.7"
          />
          <path
            d="M6 24 L18 30.5 L30 24"
            stroke={strokePrimary}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.4"
          />
        </>
      ) : variant === 'schedule' ? (
        <>
          <rect x="5" y="8" width="26" height="22" rx="3.5" stroke={strokePrimary} strokeWidth="1.25" strokeOpacity="0.65" />
          <line x1="5" y1="14" x2="31" y2="14" stroke={strokePrimary} strokeWidth="1.25" strokeOpacity="0.45" />
          <line x1="12" y1="5.5" x2="12" y2="10" stroke={strokeAccent} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="24" y1="5.5" x2="24" y2="10" stroke={strokeAccent} strokeWidth="1.5" strokeLinecap="round" />
          <path
            d="M11 21 H17 M11 25 H22"
            stroke={strokePrimary}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeOpacity="0.55"
          />
          <circle cx="24" cy="21" r="1.75" fill={strokeAccent} />
        </>
      ) : variant === 'trackers' ? (
        <>
          <line x1="5" y1="28" x2="31" y2="28" stroke={strokePrimary} strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.45" />
          <path
            d="M7 22 L13 17 L19 19.5 L28 10"
            pathLength={1}
            stroke={strokeAccent}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="editorial-line-draw"
          />
          <circle cx="28" cy="10" r="2" fill={strokeAccent} />
        </>
      ) : variant === 'horizon' ? (
        <>
          <path
            d="M4 25 Q12 18 19 22 T32 20"
            stroke={strokePrimary}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeOpacity="0.6"
          />
          <path
            d="M4 28.5 Q16 24 32 28.5"
            stroke={strokePrimary}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeOpacity="0.35"
          />
          <path
            d="M11 19 A7 7 0 0 1 25 19"
            pathLength={1}
            stroke={strokeAccent}
            strokeWidth="1.5"
            strokeLinecap="round"
            className="editorial-line-draw"
          />
          <line x1="18" y1="7" x2="18" y2="9.5" stroke={strokeAccent} strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="16" cy="16" r="8.5" stroke={strokePrimary} strokeWidth="1.25" strokeOpacity="0.7" />
          <line x1="22.5" y1="22.5" x2="29.5" y2="29.5" stroke={strokeAccent} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="13" y1="16" x2="19" y2="16" stroke={strokePrimary} strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.55" />
        </>
      )}
    </svg>
  );
}
