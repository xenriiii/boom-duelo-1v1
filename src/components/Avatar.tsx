import React from 'react';
import type { AvatarShape } from '../types/game';

export interface AvatarProps {
  shape: AvatarShape;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  connected?: boolean;
  showConnectionDot?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

const SVG_SIZE_MAP = {
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
};

const renderShape = (shape: AvatarShape, color: string) => {
  switch (shape) {
    case 'circle':
      return <circle cx="12" cy="12" r="7.5" fill={color} stroke="#0E0F12" strokeWidth="1.6" />;
    case 'square':
      return (
        <rect
          x="5"
          y="5"
          width="14"
          height="14"
          rx="1.8"
          fill={color}
          stroke="#0E0F12"
          strokeWidth="1.6"
        />
      );
    case 'triangle':
      return (
        <polygon
          points="12,4 20,19 4,19"
          fill={color}
          stroke="#0E0F12"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      );
    case 'diamond':
      return (
        <polygon
          points="12,3.5 20.5,12 12,20.5 3.5,12"
          fill={color}
          stroke="#0E0F12"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      );
    case 'hexagon':
      return (
        <polygon
          points="12,3.5 19.5,7.8 19.5,16.2 12,20.5 4.5,16.2 4.5,7.8"
          fill={color}
          stroke="#0E0F12"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      );
  }
};

export const Avatar: React.FC<AvatarProps> = ({
  shape,
  color,
  size = 'md',
  connected = true,
  showConnectionDot = false,
  className = '',
}) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-[5px] bg-[#18191D] border-2 border-[#0E0F12] shadow-insetCase shrink-0 ${SIZE_MAP[size]} ${className}`}
    >
      <svg viewBox="0 0 24 24" className={SVG_SIZE_MAP[size]} aria-hidden="true">
        {renderShape(shape, color)}
      </svg>

      {showConnectionDot && (
        <span
          title={connected ? 'Conectado' : 'Desconectado'}
          className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#121316] ${
            connected ? 'bg-wireGreen' : 'bg-wireRed'
          }`}
        />
      )}
    </div>
  );
};
