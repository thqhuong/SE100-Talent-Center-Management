import { useId, type SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

const base = (size = 18): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.85,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export function HarmonyLogoMark({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 38 38" fill="none" aria-hidden="true">
      <rect width="38" height="38" rx="11" fill="var(--logo-bg, #007C91)" />
      <rect x="7" y="10.5" width="5" height="18" rx="1.2" fill="#FFFFFF" />
      <rect x="13" y="10.5" width="5" height="18" rx="1.2" fill="#FFFFFF" />
      <rect x="19" y="10.5" width="5" height="18" rx="1.2" fill="#FFFFFF" />
      <rect x="25" y="10.5" width="5" height="18" rx="1.2" fill="#FFFFFF" />
      <rect x="10.8" y="10.5" width="3" height="10.5" rx="0.8" fill="var(--logo-key-dark, #003947)" />
      <rect x="16.8" y="10.5" width="3" height="10.5" rx="0.8" fill="var(--logo-key-dark, #003947)" />
      <rect x="22.8" y="10.5" width="3" height="10.5" rx="0.8" fill="var(--logo-key-dark, #003947)" />
    </svg>
  );
}

export function PianoWatermark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} width="90" height="36" viewBox="0 0 90 36" fill="none" aria-hidden="true">
      {[0, 12, 24, 36, 48, 60, 72].map((x) => (
        <rect key={x} x={x} y="4" width="9.5" height="30" rx="2" fill="#FFFFFF" fillOpacity="0.16" />
      ))}
      {[7, 19, 43, 55, 67].map((x) => (
        <rect key={x} x={x} y="4" width="6" height="17" rx="1.2" fill="#FFFFFF" fillOpacity="0.28" />
      ))}
    </svg>
  );
}

export function StudioPianoArt() {
  const clipId = useId();
  return (
    <svg className="studio-piano-art" viewBox="0 0 460 320" fill="none" role="img" aria-label="Minh họa phòng đàn Piano Harmony">
      <defs>
        <clipPath id={clipId}>
          <rect width="460" height="320" rx="16" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="460" height="320" rx="16" fill="var(--bg-tint)" />
        <circle cx="385" cy="52" r="82" fill="var(--brand-soft)" />
        <circle cx="72" cy="272" r="96" fill="var(--mint-bg)" />
        <rect x="52" y="44" width="356" height="232" rx="16" fill="var(--bg-surface)" />
        <rect x="76" y="68" width="308" height="38" rx="8" fill="var(--bg-subtle)" />
        <circle cx="96" cy="87" r="5" fill="var(--brand)" />
        <circle cx="114" cy="87" r="5" fill="var(--mint-accent)" />
        <rect x="294" y="83" width="70" height="8" rx="4" fill="var(--border-control)" />
        <rect x="76" y="122" width="308" height="128" rx="10" fill="#161D21" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={86 + i * 24.5} y="130" width="21.5" height="110" rx="3" fill="#FFFFFF" />
        ))}
        {[0, 1, 3, 4, 5, 7, 8, 10].map((i) => (
          <rect
            key={i}
            x={101 + i * 24.5}
            y="130"
            width="14"
            height="68"
            rx="2.5"
            fill={i === 4 ? 'var(--brand)' : '#161D21'}
          />
        ))}
      </g>
    </svg>
  );
}

export function GridIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.8" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8" />
    </svg>
  );
}

export function BookIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
}

export function CalendarIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2.2" />
      <path d="M16 2.5v4M8 2.5v4M3 9.5h18" />
    </svg>
  );
}

export function UsersIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="3.5" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.74" />
    </svg>
  );
}

export function LayersIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </svg>
  );
}

export function ReceiptIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M5 3v18l2.5-1.5L10 21l2-1.5L14 21l2.5-1.5L19 21V3H5Z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </svg>
  );
}

export function ClockIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function RoomPianoIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M7.5 5v8.5M12 5v8.5M16.5 5v8.5M3 13.5h18" />
    </svg>
  );
}

export function ToolIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />
    </svg>
  );
}

export function CheckSquareIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="m8.5 12 2.3 2.3 4.7-4.8" />
    </svg>
  );
}

export function UserShieldIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7.5" r="3.5" />
    </svg>
  );
}

export function SlidersIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="17" r="2.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function HistoryIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function SearchIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function BellIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export function PlusIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function RefreshIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M21 12a9 9 0 0 0-15.5-6.3L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 15.5 6.3L21 16" />
    </svg>
  );
}

export function VideoIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="2.5" y="6" width="13.5" height="12" rx="2.5" />
      <path d="m16 10 5.5-3v10L16 14" />
    </svg>
  );
}

export function MusicNoteIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

export function AlertCircleIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4.5M12 16h.01" />
    </svg>
  );
}

export function LogOutIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

export function MenuIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function CheckIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m5 12 4.5 4.5L19 7" />
    </svg>
  );
}

export function XIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function SunIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

export function MoonIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M19 12H5M11 18l-6-6 6-6" />
    </svg>
  );
}

export function SparklesIcon({ size = 16, className = '', ...props }: IconProps) {
  return (
    <svg {...base(size)} className={`hm-sparkles-svg ${className}`.trim()} {...props}>
      <path
        className="hm-sparkle-main"
        d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"
      />
      <path className="hm-sparkle-dot" d="M20 3v4M22 5h-4M4 17v2M5 18H3" />
    </svg>
  );
}

export function EditIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12 20h9" />
      <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />
    </svg>
  );
}

export function TrashIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export function PinIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

export function CalendarGridIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2.2" />
      <path d="M16 2.5v4M8 2.5v4M3 9.5h18" />
      <path d="M8 14h2M14 14h2M8 17.5h2M14 17.5h2" />
    </svg>
  );
}

export function FilterIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M3 6h18M7 12h10M10 18h4" />
    </svg>
  );
}

export function GuitarIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12.6 11.4C10.8 9.2 7.6 10.2 7.8 12.8c-3.4-1-5.2 4.6-3.2 6.6 2 2 7.6.2 6.6-3.2 2.6.2 3.6-3 1.4-4.8Z" />
      <path d="M12.6 11.4 18.2 5.8" />
      <path d="m17.5 5.1 2.1-2.1 1.4 1.4-2.1 2.1Z" />
      <circle cx="10.4" cy="13.6" r="1.45" />
      <path d="m5.9 15.5 2.6 2.6" />
    </svg>
  );
}

export function DrumIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M6.5 4.5 15 9.3M17.5 4.5 9 9.3" />
      <ellipse cx="12" cy="12" rx="7.5" ry="2.8" />
      <path d="M4.5 12v5.2c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V12" />
      <path d="M8.5 14.5v5.1M15.5 14.5v5.1" />
    </svg>
  );
}

export function MicrophoneIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="9" y="3" width="6" height="10" rx="3" />
      <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17v4M8.5 21h7" />
    </svg>
  );
}

export function ViolinIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12 2.5v8.8M10.2 4.2h3.6" />
      <path d="M12 8.2c-2.8 0-4.2 1.4-3.8 3.6l1.4.6c-.8.9-.8 1.9 0 2.7l-2.2.9c-.9 2.6.8 5.5 4.6 5.5s5.5-2.9 4.6-5.5l-2.2-.9c.8-.8.8-1.8 0-2.7l1.4-.6c.4-2.2-1-3.6-3.8-3.6Z" />
      <path d="M12 17.5v3.8" />
      <path d="M3.5 16.5 20.5 10.5" />
    </svg>
  );
}

