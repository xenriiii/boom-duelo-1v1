import React from 'react';

export interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  playClick?: () => void;
}

const VARIANT_CLASSES: Record<NonNullable<TactileButtonProps['variant']>, string> = {
  primary:
    'bg-safety text-cream border-[#121316] shadow-tactileOrange hover:bg-[#F36B16] active:bg-[#D45203]',
  secondary:
    'bg-panelLight text-cream border-[#121316] shadow-tactile hover:bg-[#3A3E47] active:bg-[#262930]',
  danger:
    'bg-wireRed text-cream border-[#121316] shadow-tactileRed hover:bg-[#E13434] active:bg-[#B81F1F]',
  success:
    'bg-wireGreen text-cream border-[#121316] shadow-tactileGreen hover:bg-[#32B2A2] active:bg-[#238579]',
  ghost:
    'bg-transparent text-muted border-[#32353C] shadow-tactileSm hover:text-cream hover:bg-panelLight/60 active:bg-panel',
};

const SIZE_CLASSES: Record<NonNullable<TactileButtonProps['size']>, string> = {
  sm: 'px-3 py-1.5 text-xs tracking-wider',
  md: 'px-4 py-2.5 text-sm tracking-wide',
  lg: 'px-6 py-3.5 text-base tracking-wider',
};

export const TactileButton: React.FC<TactileButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  playClick,
  onClick,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    playClick?.();
    onClick?.(e);
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={[
        'inline-flex items-center justify-center gap-2 font-display uppercase rounded-[5px] border-2 select-none transition-transform duration-75',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        disabled
          ? 'opacity-45 cursor-not-allowed shadow-none translate-y-[2px]'
          : 'cursor-pointer active:translate-y-[3px] active:shadow-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
};
