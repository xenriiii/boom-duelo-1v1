import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export interface SoundToggleProps {
  muted: boolean;
  onToggle: () => void;
}

export const SoundToggle: React.FC<SoundToggleProps> = ({ muted, onToggle }) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
      title={muted ? 'Activar sonido' : 'Silenciar sonido'}
      className="fixed top-3 right-3 z-50 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[5px] bg-panel border-2 border-[#121316] shadow-tactileSm text-cream hover:bg-panelLight active:translate-y-[2px] active:shadow-none transition-transform duration-75"
    >
      <span
        className={`w-2 h-2 rounded-full border border-black/60 ${
          muted ? 'bg-muted/50' : 'bg-wireGreen'
        }`}
      />
      {muted ? (
        <VolumeX className="w-4 h-4 text-muted" />
      ) : (
        <Volume2 className="w-4 h-4 text-cream" />
      )}
      <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-muted">
        {muted ? 'MUTE' : 'SFX'}
      </span>
    </button>
  );
};
