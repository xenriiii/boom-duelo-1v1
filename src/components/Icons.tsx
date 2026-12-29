import React from 'react';

interface ScrewHeadProps {
  className?: string;
  rotation?: number;
}

export const ScrewHead: React.FC<ScrewHeadProps> = ({ className = '', rotation = 35 }) => (
  <svg
    viewBox="0 0 20 20"
    className={`w-4 h-4 shrink-0 select-none ${className}`}
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="8.5" fill="#17181B" stroke="#0C0D0F" strokeWidth="1.2" />
    <circle cx="10" cy="10" r="6.8" fill="#32353C" stroke="#454952" strokeWidth="0.7" />
    <g transform={`rotate(${rotation} 10 10)`}>
      <rect x="3.5" y="8.6" width="13" height="2.8" rx="0.8" fill="#111215" />
      <line x1="4" y1="9.2" x2="16" y2="9.2" stroke="#070809" strokeWidth="0.7" />
    </g>
    <circle cx="7.5" cy="7.2" r="1.1" fill="#F4F1EA" fillOpacity="0.14" />
  </svg>
);

interface WireCuttersIconProps {
  className?: string;
}

export const WireCuttersIcon: React.FC<WireCuttersIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Jaws */}
    <path
      d="M8.5 3.5L12 10.5L15.5 3.5C14.2 3.1 13.1 3.3 12 4.6C10.9 3.3 9.8 3.1 8.5 3.5Z"
      fill="#C8C4BA"
      stroke="#111215"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Pivot rivet */}
    <circle cx="12" cy="10.5" r="2.1" fill="#525660" stroke="#111215" strokeWidth="1.3" />
    {/* Handles */}
    <path
      d="M10.4 12.1L6.2 20.3C5.8 21.1 6.4 21.8 7.3 21.5L9.4 20.7L11.8 13.1"
      fill="#E85D04"
      stroke="#111215"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M13.6 12.1L17.8 20.3C18.2 21.1 17.6 21.8 16.7 21.5L14.6 20.7L12.2 13.1"
      fill="#E85D04"
      stroke="#111215"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);

interface BombCaseLogoProps {
  className?: string;
}

export const BombCaseLogo: React.FC<BombCaseLogoProps> = ({ className = 'w-14 h-14' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    {/* Briefcase handle */}
    <path
      d="M22 14V10C22 8.34 23.34 7 25 7H39C40.66 7 42 8.34 42 10V14"
      stroke="#A39E93"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    {/* Outer steel case */}
    <rect
      x="6"
      y="14"
      width="52"
      height="42"
      rx="5"
      fill="#25272C"
      stroke="#0D0E10"
      strokeWidth="3"
    />
    {/* Top metallic highlight */}
    <line x1="9" y1="16.5" x2="55" y2="16.5" stroke="#F4F1EA" strokeOpacity="0.16" strokeWidth="1.5" />
    {/* Recessed timer screen */}
    <rect x="13" y="21" width="24" height="13" rx="2" fill="#121316" stroke="#0B0C0E" strokeWidth="1.5" />
    <rect x="16" y="25" width="4" height="5" rx="0.5" fill="#D62828" />
    <rect x="22" y="25" width="4" height="5" rx="0.5" fill="#D62828" />
    <rect x="28" y="25" width="6" height="5" rx="0.5" fill="#E85D04" />
    {/* Colored wires */}
    <path d="M42 23H52" stroke="#D62828" strokeWidth="3" strokeLinecap="round" />
    <path d="M42 29H52" stroke="#E09F3E" strokeWidth="3" strokeLinecap="round" />
    <path d="M42 35H52" stroke="#2A9D8F" strokeWidth="3" strokeLinecap="round" />
    {/* Bottom safety stripe */}
    <rect x="13" y="42" width="38" height="6" rx="1.5" fill="#E85D04" />
    <path d="M18 48L22 42M27 48L31 42M36 48L40 42M45 48L49 42" stroke="#1A1B1E" strokeWidth="2.5" />
  </svg>
);

interface SparkBurstProps {
  className?: string;
  color?: 'amber' | 'crimson';
}

export const SparkBurst: React.FC<SparkBurstProps> = ({
  className = 'w-14 h-14',
  color = 'amber',
}) => {
  const mainColor = color === 'crimson' ? '#EF4444' : '#F4A236';
  const coreColor = color === 'crimson' ? '#FDE047' : '#FFF7D6';

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <g stroke={mainColor} strokeWidth="2.8" strokeLinecap="round">
        <line x1="32" y1="6" x2="32" y2="17" />
        <line x1="32" y1="47" x2="32" y2="58" />
        <line x1="6" y1="32" x2="17" y2="32" />
        <line x1="47" y1="32" x2="58" y2="32" />
        <line x1="13" y1="13" x2="21" y2="21" />
        <line x1="43" y1="43" x2="51" y2="51" />
        <line x1="51" y1="13" x2="43" y2="21" />
        <line x1="21" y1="43" x2="13" y2="51" />
      </g>
      <polygon
        points="32,19 36,28 45,32 36,36 32,45 28,36 19,32 28,28"
        fill={coreColor}
        stroke={mainColor}
        strokeWidth="1.5"
      />
    </svg>
  );
};

interface InkStampProps {
  variant: 'safe' | 'detonated';
  label?: string;
  className?: string;
}

export const InkStamp: React.FC<InkStampProps> = ({ variant, label, className = '' }) => {
  const isSafe = variant === 'safe';
  const text = label ?? (isSafe ? 'SEGURA' : 'DETONADA');
  const borderClass = isSafe
    ? 'border-wireGreen text-wireGreen bg-charcoal/90'
    : 'border-wireRed text-wireRed bg-charcoal/95';

  return (
    <div
      className={`animate-stamp-slam inline-flex items-center justify-center px-2.5 py-0.5 border-2 border-dashed rounded-[3px] font-display text-[11px] sm:text-xs tracking-[0.14em] uppercase select-none shadow-sm -rotate-6 ${borderClass} ${className}`}
      style={{
        boxShadow: isSafe
          ? '0 0 0 1px rgba(42,157,143,0.4)'
          : '0 0 0 1px rgba(214,40,40,0.45)',
      }}
    >
      {text}
    </div>
  );
};
