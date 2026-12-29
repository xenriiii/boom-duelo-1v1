import React, { useEffect, useState } from 'react';
import {
  Flame,
  Lock,
  Magnet,
  Scissors,
  Shield,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  GADGET_META,
  MAX_GADGET_SLOTS,
  type GadgetType,
  type Player,
} from '../types/game';

export interface GadgetTrayProps {
  myPlayer: Player;
  rivalPlayer: Player | null;
  isMyTurn: boolean;
  canUseGadgets: boolean;
  uncutWiresCount: number;
  doubleOrNothingActive: boolean;
  shieldActiveForMe: boolean;
  rivalHandcuffed: boolean;
  onUseGadget: (gadget: GadgetType, targetGadgetIndex?: number) => void;
  playClick: () => void;
}

const GADGET_ICONS: Record<GadgetType, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  remote_snip: Scissors,
  adrenaline: Magnet,
  shield_fuse: Shield,
  double_or_nothing: Flame,
  handcuffs: Lock,
};

const GADGET_ACCENTS: Record<GadgetType, string> = {
  remote_snip: 'text-[#60A5FA] border-[#1D4ED8]',
  adrenaline: 'text-[#FF8C3B] border-safety',
  shield_fuse: 'text-wireGreen border-wireGreen',
  double_or_nothing: 'text-[#FF5A5A] border-wireRed',
  handcuffs: 'text-wireMustard border-wireMustard',
};

export const GadgetTray: React.FC<GadgetTrayProps> = ({
  myPlayer,
  rivalPlayer,
  isMyTurn,
  canUseGadgets,
  uncutWiresCount,
  doubleOrNothingActive,
  shieldActiveForMe,
  rivalHandcuffed,
  onUseGadget,
  playClick,
}) => {
  const [adrenalineTargeting, setAdrenalineTargeting] = useState(false);

  const myGadgets = myPlayer.gadgets ?? [];
  const rivalGadgets = rivalPlayer?.gadgets ?? [];

  useEffect(() => {
    if (!isMyTurn || !canUseGadgets || rivalGadgets.length === 0) {
      setAdrenalineTargeting(false);
    }
  }, [isMyTurn, canUseGadgets, rivalGadgets.length]);

  const getDisabledReason = (gadget: GadgetType): string | null => {
    if (!isMyTurn) return 'ESPERA TU TURNO';
    if (!canUseGadgets) return 'BLOQUEADO';
    if (gadget === 'remote_snip' && uncutWiresCount < 3) return 'REQ. ≥3 CABLES';
    if (gadget === 'adrenaline' && rivalGadgets.length === 0) return 'RIVAL VACÍO';
    if (gadget === 'double_or_nothing' && doubleOrNothingActive) return 'YA ACTIVO';
    if (gadget === 'shield_fuse' && shieldActiveForMe) return 'YA ARMADO';
    if (gadget === 'handcuffs' && rivalHandcuffed) return 'YA ESPOSADO';
    return null;
  };

  const handleMyGadgetClick = (gadget: GadgetType) => {
    if (getDisabledReason(gadget) !== null) return;
    playClick();

    if (gadget === 'adrenaline') {
      setAdrenalineTargeting((prev) => !prev);
      return;
    }

    setAdrenalineTargeting(false);
    onUseGadget(gadget);
  };

  const handleStealRivalGadget = (index: number) => {
    if (!adrenalineTargeting || !isMyTurn || !canUseGadgets) return;
    playClick();
    setAdrenalineTargeting(false);
    onUseGadget('adrenaline', index);
  };

  const hasAnyActiveLed = doubleOrNothingActive || shieldActiveForMe || rivalHandcuffed;
  const slotIndexes = Array.from({ length: MAX_GADGET_SLOTS }, (_, i) => i);

  return (
    <section className="panel-bevel-sm rounded-[6px] p-3 sm:p-3.5 space-y-3">
      {/* Top strip: Rival's 3 visible slots */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-[#16171B]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-wireRed shrink-0" />
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted truncate">
            RIVAL ({rivalPlayer?.name ?? '—'})
          </span>
          {adrenalineTargeting && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-safety text-cream font-mono text-[10px] font-bold uppercase tracking-wider animate-pulse">
              <Zap className="w-3 h-3" /> ELIGE PARA ROBAR
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {slotIndexes.map((idx) => {
            const g = rivalGadgets[idx];
            if (!g) {
              return (
                <div
                  key={`rival-empty-${idx}`}
                  className="panel-recessed rounded-[4px] px-2.5 py-1.5 min-w-[74px] flex items-center justify-center"
                >
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#525660]">
                    VACÍO
                  </span>
                </div>
              );
            }

            const Icon = GADGET_ICONS[g];
            const meta = GADGET_META[g];
            const isTargetable = adrenalineTargeting && isMyTurn && canUseGadgets;

            if (isTargetable) {
              return (
                <button
                  key={`rival-target-${idx}-${g}`}
                  type="button"
                  onClick={() => handleStealRivalGadget(idx)}
                  title={`Robar ${meta.name}: ${meta.description}`}
                  className="rounded-[4px] px-2.5 py-1.5 min-w-[82px] bg-safety text-cream border-2 border-[#121316] shadow-tactileSm hover:bg-[#F36B16] active:translate-y-[2px] active:shadow-none flex items-center justify-center gap-1.5 transition-transform cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
                    {meta.shortName}
                  </span>
                </button>
              );
            }

            return (
              <div
                key={`rival-slot-${idx}-${g}`}
                title={`${meta.name}: ${meta.description}`}
                className="rounded-[4px] px-2.5 py-1.5 min-w-[74px] bg-[#1B1D22] border border-[#383C46] flex items-center justify-center gap-1.5"
              >
                <Icon className="w-3.5 h-3.5 text-cream/80 shrink-0" strokeWidth={2.1} />
                <span className="font-mono text-[10px] uppercase tracking-wider text-cream/85">
                  {meta.shortName}
                </span>
              </div>
            );
          })}

          {adrenalineTargeting && (
            <button
              type="button"
              onClick={() => {
                playClick();
                setAdrenalineTargeting(false);
              }}
              className="ml-1 p-1.5 rounded-[4px] bg-[#1B1D22] border border-[#434752] text-muted hover:text-cream transition-colors"
              title="Cancelar robo"
              aria-label="Cancelar robo"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Active Status LEDs */}
      {hasAnyActiveLed && (
        <div className="flex flex-wrap items-center gap-2">
          {doubleOrNothingActive && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#2B1714] border border-wireRed font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF6B6B]">
              <span className="w-2 h-2 rounded-full bg-wireRed animate-led-urgent" />
              <Flame className="w-3.5 h-3.5" />
              <span>DOBLE O NADA ACTIVO x2</span>
            </div>
          )}
          {shieldActiveForMe && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#132926] border border-wireGreen font-mono text-[11px] font-bold uppercase tracking-wider text-wireGreen">
              <span className="w-2 h-2 rounded-full bg-wireGreen" />
              <Shield className="w-3.5 h-3.5" />
              <span>FUSIBLE ARMADO</span>
            </div>
          )}
          {rivalHandcuffed && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#2B2213] border border-wireMustard font-mono text-[11px] font-bold uppercase tracking-wider text-wireMustard">
              <span className="w-2 h-2 rounded-full bg-wireMustard" />
              <Lock className="w-3.5 h-3.5" />
              <span>RIVAL ESPOSADO — DOBLE TURNO</span>
            </div>
          )}
        </div>
      )}

      {/* Your 3 Physical Hardware Slots */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="inline-flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-safety" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cream">
              TU BANDEJA ({myGadgets.length}/{MAX_GADGET_SLOTS})
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
            {isMyTurn && canUseGadgets ? 'ACTIVO EN TU TURNO' : 'EN ESPERA'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {slotIndexes.map((idx) => {
            const gadget = myGadgets[idx];
            const slotCode = `0${idx + 1}`;

            if (!gadget) {
              return (
                <div
                  key={`my-empty-${idx}`}
                  className="panel-recessed rounded-[5px] p-2.5 min-h-[82px] flex flex-col items-center justify-center gap-1 text-center"
                >
                  <span className="font-mono text-[10px] text-[#454954] tracking-widest">
                    SLOT {slotCode}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5B606E]">
                    VACÍO
                  </span>
                </div>
              );
            }

            const Icon = GADGET_ICONS[gadget];
            const meta = GADGET_META[gadget];
            const disabledReason = getDisabledReason(gadget);
            const isDisabled = disabledReason !== null;
            const isSelectedAdrenaline = gadget === 'adrenaline' && adrenalineTargeting;

            return (
              <button
                key={`my-slot-${idx}-${gadget}`}
                type="button"
                disabled={isDisabled}
                onClick={() => handleMyGadgetClick(gadget)}
                title={`${meta.name}: ${meta.description}`}
                className={[
                  'group relative rounded-[5px] p-2.5 min-h-[82px] border-2 text-left flex flex-col justify-between transition-transform duration-75 select-none',
                  isSelectedAdrenaline
                    ? 'bg-[#362012] border-safety shadow-tactileOrange -translate-y-[1px]'
                    : isDisabled
                      ? 'bg-[#1D1F24] border-[#121316] opacity-55 cursor-not-allowed translate-y-[1px]'
                      : 'bg-panelLight border-[#121316] shadow-tactileSm hover:bg-[#373B44] active:translate-y-[2px] active:shadow-none cursor-pointer',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-1">
                  <div
                    className={[
                      'w-7 h-7 rounded-[4px] bg-[#141518] border flex items-center justify-center shrink-0',
                      GADGET_ACCENTS[gadget],
                    ].join(' ')}
                  >
                    <Icon className="w-4 h-4" strokeWidth={2.2} />
                  </div>
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[3px] bg-[#141518] text-muted border border-[#2C2F36]">
                    {meta.badge}
                  </span>
                </div>

                <div className="mt-2">
                  <div className="font-display text-xs uppercase tracking-wide text-cream leading-tight truncate">
                    {meta.shortName}
                  </div>
                  <div className="font-mono text-[9px] uppercase tracking-wider mt-0.5 truncate text-muted">
                    {isSelectedAdrenaline
                      ? 'ELIGE ARRIBA'
                      : disabledReason
                        ? disabledReason
                        : 'PULSAR'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
