import { useId, useState, type ReactNode } from 'react';

export type HeroBgVariant = 'line-art' | 'pattern' | 'studio-photo';

export const HERO_BG_ORDER: HeroBgVariant[] = ['line-art', 'pattern', 'studio-photo'];

const STORAGE_KEY = 'harmony.heroBgIndex';
let resolvedForThisLoad: HeroBgVariant | null = null;

export interface HeroBgOption {
  id: '1' | '2' | '3';
  key: HeroBgVariant;
  shortLabel: string;
  compactLabel: string;
  label: string;
  description: string;
}

export const HERO_BG_OPTIONS: HeroBgOption[] = [
  {
    id: '1',
    key: 'line-art',
    shortLabel: 'Bản 1 · Nét vẽ',
    compactLabel: 'Nét vẽ',
    label: 'Bản 1 · Nét vẽ nhạc cụ',
    description: 'Guitar, piano, micro và trống nét mảnh bao khung hai bên',
  },
  {
    id: '2',
    key: 'pattern',
    shortLabel: 'Bản 2 · Hoa văn',
    compactLabel: 'Hoa văn',
    label: 'Bản 2 · Hoa văn âm nhạc',
    description: 'Họa tiết nhạc cụ và khuông nhạc lặp chuyển động chéo tinh tế',
  },
  {
    id: '3',
    key: 'studio-photo',
    shortLabel: 'Bản 3 · Ảnh mờ',
    compactLabel: 'Ảnh mờ',
    label: 'Bản 3 · Ảnh phòng nhạc mờ',
    description: 'Ảnh phòng nhạc sáng tối giản phủ lớp sương mờ hòa nền',
  },
];

export function parseHeroBgVariant(raw: string | null): HeroBgVariant {
  if (raw === '2' || raw === 'pattern') return 'pattern';
  if (raw === '3' || raw === 'studio-photo') return 'studio-photo';
  return 'line-art';
}

export function heroBgVariantToParam(variant: HeroBgVariant): '1' | '2' | '3' {
  if (variant === 'pattern') return '2';
  if (variant === 'studio-photo') return '3';
  return '1';
}

export function getNextHeroBgVariant(current: HeroBgVariant): HeroBgVariant {
  const idx = HERO_BG_ORDER.indexOf(current);
  return HERO_BG_ORDER[(idx + 1) % HERO_BG_ORDER.length];
}

export function persistHeroBgVariant(variant: HeroBgVariant): void {
  try {
    const idx = HERO_BG_ORDER.indexOf(variant);
    if (idx >= 0) {
      localStorage.setItem(STORAGE_KEY, String(idx));
    }
  } catch {
    /* ignore private mode / quota errors */
  }
}

export function resolveInitialHeroBg(): HeroBgVariant {
  if (resolvedForThisLoad) return resolvedForThisLoad;
  if (typeof window === 'undefined') return 'line-art';

  const explicitParam = new URLSearchParams(window.location.search).get('bg');
  if (explicitParam === '1' || explicitParam === '2' || explicitParam === '3') {
    const chosen = parseHeroBgVariant(explicitParam);
    persistHeroBgVariant(chosen);
    resolvedForThisLoad = chosen;
    return chosen;
  }

  let nextIdx = 0;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const parsed = Number.parseInt(saved, 10);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < HERO_BG_ORDER.length) {
        nextIdx = (parsed + 1) % HERO_BG_ORDER.length;
      }
    }
  } catch {
    nextIdx = 0;
  }

  const chosen = HERO_BG_ORDER[nextIdx];
  persistHeroBgVariant(chosen);
  resolvedForThisLoad = chosen;
  return chosen;
}

function LineArtBackdrop() {
  return (
    <svg
      className="hm-lp-hero-svg hm-lp-hero-svg--line-art"
      viewBox="0 0 1440 680"
      fill="none"
      preserveAspectRatio="xMidYMin meet"
      aria-hidden="true"
    >
      {/* Subtle sweeping 5-line musical staff behind the hero */}
      <g className="hm-lp-staff-group" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
        {[0, 9, 18, 27, 36].map((dy) => (
          <path
            key={`top-${dy}`}
            d={`M-40 ${168 + dy} C 260 ${108 + dy}, 480 ${236 + dy}, 760 ${176 + dy} S 1210 ${106 + dy}, 1480 ${178 + dy}`}
          />
        ))}
        {[0, 8, 16, 24, 32].map((dy) => (
          <path
            key={`bot-${dy}`}
            d={`M-40 ${508 + dy} C 220 ${562 + dy}, 510 ${456 + dy}, 820 ${512 + dy} S 1220 ${570 + dy}, 1480 ${486 + dy}`}
          />
        ))}
      </g>

      {/* Left Side Framing: Acoustic Guitar */}
      <g className="hm-lp-float-a">
        <g
          className="hm-lp-instrument-group"
          transform="translate(148, 214) rotate(-20)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M-8 -134 L8 -134 L6 -32 L-6 -32 Z" />
          <path d="M-12 -174 L12 -174 L9 -134 L-9 -134 Z" />
          <line x1="-17" y1="-164" x2="-11" y2="-164" />
          <line x1="-17" y1="-154" x2="-11" y2="-154" />
          <line x1="-17" y1="-144" x2="-11" y2="-144" />
          <line x1="11" y1="-164" x2="17" y2="-164" />
          <line x1="11" y1="-154" x2="17" y2="-154" />
          <line x1="11" y1="-144" x2="17" y2="-144" />
          {[-116, -98, -80, -62, -46].map((y) => (
            <line key={y} x1="-6.5" y1={y} x2="6.5" y2={y} strokeOpacity="0.6" />
          ))}
          <path
            className="hm-lp-instrument-fill"
            d="M0 -34 C 34 -34, 46 -8, 42 18 C 39 36, 27 42, 27 56 C 27 72, 60 88, 56 128 C 52 162, 26 178, 0 178 C -26 178, -52 162, -56 128 C -60 88, -27 72, -27 56 C -27 42, -39 36, -42 18 C -46 -8, -34 -34, 0 -34 Z"
          />
          <circle cx="0" cy="40" r="16" />
          <circle cx="0" cy="40" r="21" strokeDasharray="3 4" strokeOpacity="0.55" />
          <rect x="-18" y="112" width="36" height="9" rx="2.5" />
          <line x1="-12" y1="116.5" x2="12" y2="116.5" strokeOpacity="0.65" />
          <line x1="-3.5" y1="-134" x2="-6" y2="112" strokeWidth="0.7" strokeOpacity="0.4" />
          <line x1="0" y1="-134" x2="0" y2="112" strokeWidth="0.7" strokeOpacity="0.4" />
          <line x1="3.5" y1="-134" x2="6" y2="112" strokeWidth="0.7" strokeOpacity="0.4" />
        </g>
      </g>

      {/* Left Side Framing: Minimal Piano Keyboard Ribbon */}
      <g className="hm-lp-float-b">
        <g
          className="hm-lp-instrument-group"
          transform="translate(52, 438) rotate(-8)"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect className="hm-lp-instrument-fill" x="0" y="0" width="216" height="86" rx="10" />
          {[24, 48, 72, 96, 120, 144, 168, 192].map((x) => (
            <line key={x} x1={x} y1="0" x2={x} y2="86" strokeOpacity="0.75" />
          ))}
          {[17, 41, 89, 113, 137, 185].map((x) => (
            <rect
              key={`bk-${x}`}
              x={x}
              y="0"
              width="14"
              height="50"
              rx="3"
              fill="currentColor"
              fillOpacity="0.18"
            />
          ))}
        </g>
      </g>

      {/* Left Floating Notes */}
      <g className="hm-lp-float-b">
        <g
          className="hm-lp-accent-notes"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g transform="translate(268, 112) rotate(-10)">
            <ellipse cx="0" cy="24" rx="6.5" ry="4.5" transform="rotate(-18 0 24)" />
            <path d="M6 22 L6 -8 C 14 -6, 19 0, 18 8" />
          </g>
          <g transform="translate(274, 344) rotate(8)">
            <ellipse cx="0" cy="24" rx="6" ry="4.2" transform="rotate(-18 0 24)" />
            <ellipse cx="22" cy="18" rx="6" ry="4.2" transform="rotate(-18 22 18)" />
            <path d="M5.5 22 L5.5 -4 L27.5 -10 L27.5 16" />
            <line x1="5.5" y1="3" x2="27.5" y2="-3" />
          </g>
        </g>
      </g>

      {/* Right Side Framing: Condenser Studio Microphone */}
      <g className="hm-lp-float-b">
        <g
          className="hm-lp-instrument-group"
          transform="translate(1284, 186) rotate(11)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect className="hm-lp-instrument-fill" x="-26" y="-82" width="52" height="92" rx="26" />
          {[-58, -46, -34, -22].map((y) => (
            <line key={y} x1="-18" y1={y} x2="18" y2={y} strokeOpacity="0.65" />
          ))}
          <line x1="-26" y1="-10" x2="26" y2="-10" />
          <path d="M-40 -32 L-40 -6 C -40 24, 40 24, 40 -6 L40 -32" />
          <line x1="-46" y1="-20" x2="-34" y2="-20" />
          <line x1="34" y1="-20" x2="46" y2="-20" />
          <line x1="0" y1="24" x2="0" y2="112" />
          <path d="M-36 116 C -18 108, 18 108, 36 116" />
          <line x1="-42" y1="118" x2="42" y2="118" />
          <path d="M-58 -58 A 34 34 0 0 0 -58 -12" strokeOpacity="0.6" />
          <path d="M-74 -72 A 54 54 0 0 0 -74 2" strokeOpacity="0.38" />
          <path d="M58 -58 A 34 34 0 0 1 58 -12" strokeOpacity="0.6" />
        </g>
      </g>

      {/* Right Side Framing: Minimalist Drum & Cymbal + Sticks */}
      <g className="hm-lp-float-a">
        <g
          className="hm-lp-instrument-group"
          transform="translate(1152, 422) rotate(5)"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            className="hm-lp-instrument-fill"
            d="M0 24 L0 74 C 0 88, 114 88, 114 74 L114 24"
          />
          <ellipse className="hm-lp-instrument-fill" cx="57" cy="24" rx="57" ry="15" />
          <ellipse cx="57" cy="24" rx="46" ry="10.5" strokeOpacity="0.45" />
          {[18, 38, 57, 76, 96].map((x) => (
            <line key={x} x1={x} y1="36" x2={x} y2="80" strokeOpacity="0.55" />
          ))}
          <line x1="57" y1="88" x2="57" y2="124" />
          <line x1="57" y1="108" x2="32" y2="132" />
          <line x1="57" y1="108" x2="82" y2="132" />
          <line x1="20" y1="6" x2="96" y2="-18" />
          <circle cx="98" cy="-19" r="3" />
          <line x1="94" y1="8" x2="20" y2="-20" />
          <circle cx="18" cy="-21" r="3" />
          <line x1="146" y1="-26" x2="146" y2="120" strokeOpacity="0.7" />
          <line x1="146" y1="98" x2="124" y2="124" strokeOpacity="0.7" />
          <line x1="146" y1="98" x2="168" y2="124" strokeOpacity="0.7" />
          <ellipse className="hm-lp-instrument-fill" cx="146" cy="-18" rx="44" ry="9" transform="rotate(-14 146 -18)" />
          <path d="M138 -20 C 142 -28, 150 -28, 154 -20" />
        </g>
      </g>

      {/* Right Floating Notes */}
      <g className="hm-lp-float-a">
        <g
          className="hm-lp-accent-notes"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g transform="translate(1134, 128) rotate(-8)">
            <ellipse cx="0" cy="24" rx="6" ry="4.2" transform="rotate(-18 0 24)" />
            <ellipse cx="22" cy="18" rx="6" ry="4.2" transform="rotate(-18 22 18)" />
            <path d="M5.5 22 L5.5 -4 L27.5 -10 L27.5 16" />
            <line x1="5.5" y1="3" x2="27.5" y2="-3" />
          </g>
          <g transform="translate(1122, 336) rotate(12)">
            <ellipse cx="0" cy="20" rx="5.5" ry="3.8" transform="rotate(-18 0 20)" />
            <path d="M5 18 L5 -8 C 12 -6, 16 -1, 15 6" />
          </g>
        </g>
      </g>
    </svg>
  );
}

function PatternBackdrop() {
  const patternId = useId();
  return (
    <div className="hm-lp-pattern-mask" aria-hidden="true">
      <div className="hm-lp-pattern-mover">
        <svg className="hm-lp-hero-svg hm-lp-hero-svg--pattern" width="100%" height="100%">
          <defs>
            <pattern id={patternId} width="240" height="240" patternUnits="userSpaceOnUse">
              <g stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.22">
                <line x1="0" y1="92" x2="240" y2="92" />
                <line x1="0" y1="100" x2="240" y2="100" />
                <line x1="0" y1="108" x2="240" y2="108" />
                <line x1="0" y1="116" x2="240" y2="116" />
                <line x1="0" y1="212" x2="240" y2="212" />
                <line x1="0" y1="220" x2="240" y2="220" />
              </g>
              <g
                transform="translate(22, 24) rotate(-8)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="0" y="0" width="44" height="24" rx="4" />
                <line x1="11" y1="0" x2="11" y2="24" />
                <line x1="22" y1="0" x2="22" y2="24" />
                <line x1="33" y1="0" x2="33" y2="24" />
                <rect x="8" y="0" width="6" height="13" rx="1.2" fill="currentColor" fillOpacity="0.32" />
                <rect x="19" y="0" width="6" height="13" rx="1.2" fill="currentColor" fillOpacity="0.32" />
                <rect x="30" y="0" width="6" height="13" rx="1.2" fill="currentColor" fillOpacity="0.32" />
              </g>
              <g
                transform="translate(108, 34) rotate(8)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <ellipse cx="4" cy="24" rx="4.2" ry="2.8" transform="rotate(-18 4 24)" />
                <ellipse cx="18" cy="20" rx="4.2" ry="2.8" transform="rotate(-18 18 20)" />
                <path d="M7.5 22.5 L7.5 4 L21.5 0 L21.5 18.5" />
              </g>
              <g
                transform="translate(182, 22) rotate(12)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="-7" y="0" width="14" height="22" rx="7" />
                <line x1="-4" y1="8" x2="4" y2="8" strokeOpacity="0.6" />
                <path d="M-11 11 L-11 16 C -11 26, 11 26, 11 16 L11 11" />
                <line x1="0" y1="24" x2="0" y2="38" />
                <line x1="-8" y1="38" x2="8" y2="38" />
              </g>
              <g
                transform="translate(66, 138) rotate(-22)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="0" y1="-22" x2="0" y2="0" />
                <rect x="-3.5" y="-27" width="7" height="6" rx="1.5" />
                <path d="M0 -1 C 8 -1, 10 5, 9 11 C 8 15, 6 16, 6 20 C 6 24, 14 28, 13 38 C 12 45, 6 48, 0 48 C -6 48, -12 45, -13 38 C -14 28, -6 24, -6 20 C -6 16, -8 15, -9 11 C -10 5, -8 -1, 0 -1 Z" />
                <circle cx="0" cy="18" r="4" />
                <line x1="-5" y1="35" x2="5" y2="35" />
              </g>
              <g
                transform="translate(168, 148) rotate(8)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M0 10 L0 26 C 0 32, 34 32, 34 26 L34 10" />
                <ellipse cx="17" cy="10" rx="17" ry="5.5" />
                <line x1="8" y1="15" x2="8" y2="29" strokeOpacity="0.55" />
                <line x1="17" y1="16" x2="17" y2="30" strokeOpacity="0.55" />
                <line x1="26" y1="15" x2="26" y2="29" strokeOpacity="0.55" />
                <line x1="5" y1="4" x2="29" y2="-6" />
                <line x1="29" y1="4" x2="5" y2="-6" />
              </g>
              <g
                transform="translate(16, 178) rotate(-12)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <ellipse cx="4" cy="18" rx="4.2" ry="2.8" transform="rotate(-18 4 18)" />
                <path d="M7.5 16.5 L7.5 0 C 12 1.5, 15 5, 14 10" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      </div>
    </div>
  );
}

function StudioPhotoBackdrop() {
  return (
    <>
      <img
        src="/images/login-hero-bg.jpg"
        alt=""
        className="hm-lp-hero-bg-img"
      />
      <div className="hm-lp-hero-bg-veil" />
      <svg
        className="hm-lp-hero-svg hm-lp-hero-svg--wave"
        viewBox="0 0 1440 240"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-20 148 C 240 62, 500 218, 780 132 S 1220 58, 1460 146"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeOpacity="0.32"
        />
        <path
          d="M-20 166 C 240 82, 500 232, 780 148 S 1220 78, 1460 164"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.18"
        />
      </svg>
    </>
  );
}

interface SpriteConfig {
  id: string;
  motionClass: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  icon: ReactNode;
}

const MUSIC_SPRITES: SpriteConfig[] = [
  {
    id: 'guitar-diag',
    motionClass: 'hm-sprite-diag-up-right',
    top: '8%',
    size: 46,
    duration: '28s',
    delay: '-5s',
    icon: (
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <line x1="24" y1="6" x2="24" y2="20" />
        <rect x="21" y="3" width="6" height="4" rx="1" />
        <path d="M24 19 C 30 19, 32 24, 31 28 C 30 31, 28 32, 28 34 C 28 37, 34 39, 33 43 C 32 46, 28 47, 24 47 C 20 47, 16 46, 15 43 C 14 39, 20 37, 20 34 C 20 32, 18 31, 17 28 C 16 24, 18 19, 24 19 Z" />
        <circle cx="24" cy="31" r="3" />
      </svg>
    ),
  },
  {
    id: 'piano-drift',
    motionClass: 'hm-sprite-drift-right',
    top: '14%',
    size: 48,
    duration: '31s',
    delay: '-13s',
    icon: (
      <svg viewBox="0 0 48 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="42" height="24" rx="4" />
        <line x1="13.5" y1="4" x2="13.5" y2="28" />
        <line x1="24" y1="4" x2="24" y2="28" />
        <line x1="34.5" y1="4" x2="34.5" y2="28" />
        <rect x="10.5" y="4" width="6" height="14" rx="1.2" fill="currentColor" fillOpacity="0.28" />
        <rect x="21" y="4" width="6" height="14" rx="1.2" fill="currentColor" fillOpacity="0.28" />
        <rect x="31.5" y="4" width="6" height="14" rx="1.2" fill="currentColor" fillOpacity="0.28" />
      </svg>
    ),
  },
  {
    id: 'mic-diag-left',
    motionClass: 'hm-sprite-diag-up-left',
    top: '10%',
    size: 42,
    duration: '26s',
    delay: '-9s',
    icon: (
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="17" y="5" width="14" height="22" rx="7" />
        <line x1="20" y1="12" x2="28" y2="12" />
        <line x1="20" y1="17" x2="28" y2="17" />
        <path d="M12 18 L12 22 C 12 31, 36 31, 36 22 L36 18" />
        <line x1="24" y1="29" x2="24" y2="42" />
        <line x1="16" y1="42" x2="32" y2="42" />
      </svg>
    ),
  },
  {
    id: 'drum-drift-left',
    motionClass: 'hm-sprite-drift-left',
    top: '44%',
    size: 46,
    duration: '34s',
    delay: '-20s',
    icon: (
      <svg viewBox="0 0 48 40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 15 L7 30 C 7 36, 41 36, 41 30 L41 15" />
        <ellipse cx="24" cy="15" rx="17" ry="5.5" />
        <line x1="15" y1="20" x2="15" y2="33" strokeOpacity="0.6" />
        <line x1="24" y1="21" x2="24" y2="34" strokeOpacity="0.6" />
        <line x1="33" y1="20" x2="33" y2="33" strokeOpacity="0.6" />
        <line x1="12" y1="9" x2="36" y2="2" />
        <line x1="36" y1="9" x2="12" y2="2" />
      </svg>
    ),
  },
  {
    id: 'note-eighth-right',
    motionClass: 'hm-sprite-drift-right',
    top: '28%',
    size: 32,
    duration: '24s',
    delay: '-2s',
    icon: (
      <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="27" rx="5" ry="3.5" transform="rotate(-18 12 27)" />
        <path d="M16.5 25 L16.5 7 C 22 9, 27 13, 25 19" />
      </svg>
    ),
  },
  {
    id: 'note-beam-diag',
    motionClass: 'hm-sprite-diag-up-right',
    top: '18%',
    size: 36,
    duration: '23s',
    delay: '-15s',
    icon: (
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="10" cy="30" rx="4.5" ry="3" transform="rotate(-18 10 30)" />
        <ellipse cx="28" cy="25" rx="4.5" ry="3" transform="rotate(-18 28 25)" />
        <path d="M14 28 L14 10 L32 5 L32 23" />
        <line x1="14" y1="15" x2="32" y2="10" />
      </svg>
    ),
  },
  {
    id: 'wave-drift-left',
    motionClass: 'hm-sprite-drift-left',
    top: '12%',
    size: 40,
    duration: '29s',
    delay: '-7s',
    icon: (
      <svg viewBox="0 0 44 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <line x1="5" y1="11" x2="5" y2="17" />
        <line x1="12" y1="6" x2="12" y2="22" />
        <line x1="19" y1="3" x2="19" y2="25" />
        <line x1="26" y1="8" x2="26" y2="20" />
        <line x1="33" y1="5" x2="33" y2="23" />
        <line x1="40" y1="11" x2="40" y2="17" />
      </svg>
    ),
  },
  {
    id: 'note-pair-diag-left',
    motionClass: 'hm-sprite-diag-up-left',
    top: '22%',
    size: 34,
    duration: '27s',
    delay: '-18s',
    icon: (
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="10" cy="28" rx="4.2" ry="2.8" transform="rotate(-18 10 28)" />
        <ellipse cx="26" cy="24" rx="4.2" ry="2.8" transform="rotate(-18 26 24)" />
        <path d="M14 26 L14 8 L30 4 L30 22" />
      </svg>
    ),
  },
];

function AnimatedMusicSprites() {
  return (
    <div className="hm-lp-sprite-stage" aria-hidden="true">
      {MUSIC_SPRITES.map((sp) => (
        <span
          key={sp.id}
          className={`hm-lp-sprite ${sp.motionClass}`}
          style={{
            top: sp.top,
            width: sp.size,
            height: sp.size,
            animationDuration: sp.duration,
            animationDelay: sp.delay,
          }}
        >
          {sp.icon}
        </span>
      ))}
    </div>
  );
}

export function AppPatternBackground() {
  return (
    <div className="hm-app-pattern-bg" aria-hidden="true">
      <PatternBackdrop />
      <AnimatedMusicSprites />
    </div>
  );
}

export function HeroBackground({ variant }: { variant: HeroBgVariant }) {
  return (
    <div className="hm-lp-hero-bg" data-variant={variant} aria-hidden="true">
      <div className={`hm-lp-hero-layer hm-lp-hero-bg--line-art ${variant === 'line-art' ? 'is-active' : ''}`}>
        <LineArtBackdrop />
      </div>
      <div className={`hm-lp-hero-layer hm-lp-hero-bg--pattern ${variant === 'pattern' ? 'is-active' : ''}`}>
        <PatternBackdrop />
      </div>
      <div className={`hm-lp-hero-layer hm-lp-hero-bg--studio-photo ${variant === 'studio-photo' ? 'is-active' : ''}`}>
        <StudioPhotoBackdrop />
      </div>
      <AnimatedMusicSprites />
    </div>
  );
}

export function HeroBgSwitcher({
  variant,
  onChange,
}: {
  variant: HeroBgVariant;
  onChange: (next: HeroBgVariant) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  if (collapsed) {
    return (
      <div className="hm-lp-bg-switcher is-collapsed" role="region" aria-label="Chọn nền giao diện Hero">
        <button
          type="button"
          className="hm-lp-bg-switcher-btn is-active"
          onClick={() => setCollapsed(false)}
        >
          Chọn nền Hero
        </button>
      </div>
    );
  }

  return (
    <div className="hm-lp-bg-switcher" role="region" aria-label="Chọn nền giao diện Hero">
      <span className="hm-lp-bg-switcher-label">Nền Hero · Bấm vùng Hero để đổi</span>
      <div className="hm-lp-bg-switcher-options" role="tablist" aria-label="Các phiên bản nền Hero">
        {HERO_BG_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            role="tab"
            aria-selected={variant === opt.key}
            title={opt.description}
            className={`hm-lp-bg-switcher-btn ${variant === opt.key ? 'is-active' : ''}`}
            onClick={() => onChange(opt.key)}
          >
            <span className="hm-lp-bg-label-full">{opt.shortLabel}</span>
            <span className="hm-lp-bg-label-compact">{opt.compactLabel}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="hm-lp-bg-switcher-hide"
        aria-label="Thu gọn thanh chọn nền"
        title="Thu gọn để xem toàn cảnh"
        onClick={() => setCollapsed(true)}
      >
        ×
      </button>
    </div>
  );
}
