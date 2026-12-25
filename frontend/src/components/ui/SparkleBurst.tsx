import type { CSSProperties } from 'react';

interface SparkleBurstProps {
  /** Incrementing trigger key (0 = inactive). Each new positive value plays one burst. */
  readonly burstKey: number;
  /** Diameter of the SVG container in px (44 keeps bursts neatly inside 44×44 touch targets). */
  readonly size?: number | undefined;
}

interface DotSpec {
  readonly dx: number;
  readonly dy: number;
  readonly r: number;
  readonly color: string;
  readonly delayMs: number;
}

const DOTS: readonly DotSpec[] = [
  { dx: 0, dy: -16, r: 2.1, color: 'var(--accent)', delayMs: 0 },
  { dx: 12, dy: -11, r: 1.7, color: 'var(--status-slipping)', delayMs: 25 },
  { dx: 16, dy: 0, r: 1.9, color: 'var(--accent)', delayMs: 15 },
  { dx: 11, dy: 12, r: 1.6, color: 'var(--status-slipping)', delayMs: 40 },
  { dx: 0, dy: 16, r: 2.0, color: 'var(--accent)', delayMs: 20 },
  { dx: -12, dy: 11, r: 1.7, color: 'var(--status-slipping)', delayMs: 35 },
  { dx: -16, dy: -1, r: 1.9, color: 'var(--accent)', delayMs: 10 },
  { dx: -11, dy: -12, r: 1.6, color: 'var(--status-slipping)', delayMs: 30 },
];

export function SparkleBurst({ burstKey, size = 44 }: SparkleBurstProps) {
  if (burstKey <= 0) return null;

  const half = size / 2;

  return (
    <svg
      key={burstKey}
      width={size}
      height={size}
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
    >
      {DOTS.map((dot, idx) => {
        const style: CSSProperties & { '--sx': string; '--sy': string } = {
          transformBox: 'fill-box',
          transformOrigin: 'center',
          animationDelay: `${String(dot.delayMs)}ms`,
          '--sx': `${String(dot.dx)}px`,
          '--sy': `${String(dot.dy)}px`,
        };
        return (
          <circle
            key={idx}
            cx={half}
            cy={half}
            r={dot.r}
            fill={dot.color}
            className="sparkle-burst-dot"
            style={style}
          />
        );
      })}
    </svg>
  );
}
