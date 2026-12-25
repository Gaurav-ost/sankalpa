import { useEffect, useState } from 'react';
import { getZonedParts } from '../../lib/date';

type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

interface PhaseConfig {
  readonly label: string;
  readonly greeting: string;
  readonly skyTopVar: string;
  readonly skyBottomVar: string;
  readonly orbColor: string;
  readonly hillBack: string;
  readonly hillFront: string;
  readonly orbCx: number;
  readonly orbCy: number;
  readonly isMoon: boolean;
}

const PHASE_CONFIG: Readonly<Record<DayPhase, PhaseConfig>> = {
  dawn: {
    label: 'Dawn',
    greeting: 'Good morning',
    skyTopVar: 'var(--sky-dawn-top)',
    skyBottomVar: 'var(--sky-dawn-bottom)',
    orbColor: 'var(--status-slipping)',
    hillBack: 'rgba(196, 122, 83, 0.14)',
    hillFront: 'rgba(31, 157, 120, 0.16)',
    orbCx: 62,
    orbCy: 50,
    isMoon: false,
  },
  day: {
    label: 'Day',
    greeting: 'Good afternoon',
    skyTopVar: 'var(--sky-day-top)',
    skyBottomVar: 'var(--sky-day-bottom)',
    orbColor: 'var(--status-slipping)',
    hillBack: 'rgba(91, 132, 177, 0.14)',
    hillFront: 'rgba(31, 157, 120, 0.18)',
    orbCx: 112,
    orbCy: 24,
    isMoon: false,
  },
  dusk: {
    label: 'Dusk',
    greeting: 'Good evening',
    skyTopVar: 'var(--sky-dusk-top)',
    skyBottomVar: 'var(--sky-dusk-bottom)',
    orbColor: '#c47a53',
    hillBack: 'rgba(196, 122, 83, 0.16)',
    hillFront: 'rgba(31, 157, 120, 0.14)',
    orbCx: 164,
    orbCy: 46,
    isMoon: false,
  },
  night: {
    label: 'Night',
    greeting: 'Good evening',
    skyTopVar: 'var(--sky-night-top)',
    skyBottomVar: 'var(--sky-night-bottom)',
    orbColor: 'var(--accent)',
    hillBack: 'rgba(91, 132, 177, 0.14)',
    hillFront: 'rgba(31, 157, 120, 0.14)',
    orbCx: 158,
    orbCy: 25,
    isMoon: true,
  },
};

function getDayPhase(hour24: number): DayPhase {
  if (hour24 >= 5 && hour24 < 10) return 'dawn';
  if (hour24 >= 10 && hour24 < 17) return 'day';
  if (hour24 >= 17 && hour24 < 20) return 'dusk';
  return 'night';
}

function formatLiveClock(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }
}

interface TimeOfDayHeaderProps {
  readonly timeZone: string;
  readonly eyebrow?: string | undefined;
  readonly headingPrefix?: string | undefined;
  readonly headingItalic?: string | undefined;
  readonly userName?: string | undefined;
  readonly subtitle: string;
  readonly useDesktopH1?: boolean | undefined;
}

export function TimeOfDayHeader({
  timeZone,
  eyebrow,
  headingPrefix,
  headingItalic,
  userName = 'Gaurav',
  subtitle,
  useDesktopH1 = true,
}: TimeOfDayHeaderProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1_000);
    return () => {
      window.clearInterval(id);
    };
  }, []);

  const parts = getZonedParts(now, timeZone);
  const phase = getDayPhase(parts.hour);
  const cfg = PHASE_CONFIG[phase];
  const clockStr = formatLiveClock(now, timeZone);

  const prefix = headingPrefix ?? `${cfg.greeting},`;
  const italicWord = headingItalic ?? `${userName}.`;

  return (
    <header
      className="editorial-card stagger-enter relative overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-4 md:px-6 md:py-6"
      style={{
        backgroundImage: `linear-gradient(135deg, ${cfg.skyTopVar} 0%, transparent 56%, ${cfg.skyBottomVar} 100%)`,
      }}
    >
      {/* Minimal geometric horizon illustration (strictly calm teal/amber/stone/obsidian hues) */}
      <svg
        viewBox="0 0 220 84"
        preserveAspectRatio="xMaxYMax slice"
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 h-full w-[132px] opacity-65 sm:w-[220px] sm:opacity-90 md:w-[260px]"
      >
        {/* Subtle celestial orbit ring */}
        <circle
          cx={cfg.orbCx}
          cy={cfg.orbCy}
          r={phase === 'night' ? 17 : 22}
          fill="none"
          stroke={cfg.orbColor}
          strokeOpacity="0.14"
          strokeWidth="1"
        />

        {/* Sun or crescent moon */}
        {cfg.isMoon ? (
          <g opacity="0.72">
            <circle cx={cfg.orbCx} cy={cfg.orbCy} r="7.5" fill={cfg.orbColor} fillOpacity="0.7" />
            <circle cx={cfg.orbCx + 3.6} cy={cfg.orbCy - 2} r="6.8" fill="var(--bg-panel)" />
            <circle cx="122" cy="18" r="1.1" fill="var(--text-muted)" fillOpacity="0.65" />
            <circle cx="192" cy="20" r="1.2" fill="var(--text-muted)" fillOpacity="0.5" />
            <circle cx="140" cy="34" r="0.9" fill="var(--text-muted)" fillOpacity="0.5" />
          </g>
        ) : (
          <circle cx={cfg.orbCx} cy={cfg.orbCy} r="9" fill={cfg.orbColor} fillOpacity="0.55" />
        )}

        {/* Layered calm hills */}
        <path
          d="M 10 84 Q 72 44 134 62 T 220 50 L 220 84 Z"
          fill={cfg.hillBack}
        />
        <path
          d="M 38 84 Q 108 54 176 68 T 220 62 L 220 84 Z"
          fill={cfg.hillFront}
        />
        <path
          d="M 38 84 Q 108 54 176 68 T 220 62"
          fill="none"
          stroke="var(--accent)"
          strokeOpacity="0.24"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative z-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] leading-[16px] font-medium tracking-[0.06em] text-[var(--text-secondary)] uppercase">
            <span>{eyebrow ?? cfg.label}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span className="tnum tracking-[0.02em] text-[var(--text-secondary)]">{clockStr}</span>
          </div>

          {useDesktopH1 ? (
            <>
              <h1 className="font-editorial mt-1 hidden text-[36px] leading-[40px] text-[var(--text-primary)] md:block">
                {prefix}{' '}
                <em className="text-[var(--accent-text)]">{italicWord}</em>
              </h1>
              <h2 className="font-editorial mt-1 text-[28px] leading-[32px] text-[var(--text-primary)] md:hidden">
                {prefix}{' '}
                <em className="text-[var(--accent-text)]">{italicWord}</em>
              </h2>
            </>
          ) : (
            <h2 className="font-editorial mt-1 text-[28px] leading-[32px] text-[var(--text-primary)] md:text-[34px] md:leading-[38px]">
              {prefix}{' '}
              <em className="text-[var(--accent-text)]">{italicWord}</em>
            </h2>
          )}

          <p className="mt-1 max-w-[480px] text-[13px] leading-[18px] text-[var(--text-secondary)]">
            {subtitle}
          </p>
        </div>
      </div>
    </header>
  );
}
