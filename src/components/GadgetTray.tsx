import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Flame,
  Lock,
  Magnet,
  Scissors,
  Shield,
  Wrench,
  X,
  Zap,
  type LucideIcon,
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

const GADGET_ICONS: Record<GadgetType, LucideIcon> = {
  remote_snip: Scissors,
  adrenaline: Magnet,
  shield_fuse: Shield,
  double_or_nothing: Flame,
  handcuffs: Lock,
};

const GADGET_ACCENTS: Record<GadgetType, { iconBox: string; badge: string }> = {
  remote_snip: {
    iconBox: 'text-[#60A5FA] border-[#1D4ED8] bg-[#101829]',
    badge: 'text-[#93C5FD] border-[#1D4ED8]/70 bg-[#101829]',
  },
  adrenaline: {
    iconBox: 'text-[#FF8C3B] border-safety bg-[#26160D]',
    badge: 'text-[#FFB074] border-safety/70 bg-[#26160D]',
  },
  shield_fuse: {
    iconBox: 'text-wireGreen border-wireGreen bg-[#0F2421]',
    badge: 'text-[#61CFC1] border-wireGreen/70 bg-[#0F2421]',
  },
  double_or_nothing: {
    iconBox: 'text-[#FF5A5A] border-wireRed bg-[#291214]',
    badge: 'text-[#FF9B9B] border-wireRed/70 bg-[#291214]',
  },
  handcuffs: {
    iconBox: 'text-wireMustard border-wireMustard bg-[#261E11]',
    badge: 'text-[#F4C97A] border-wireMustard/70 bg-[#261E11]',
  },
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
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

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
    if (gadget === 'adrenaline' && rivalGadgets.length === 0) return 'RIVAL SIN GADGETS';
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
    <section className="panel-bevel-sm rounded-[6px] p-3 flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Top compact section: Rival's 3 visible gadget slots */}
      <div className="shrink-0 pb-2.5 border-b border-[#16171B] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-wireRed shrink-0" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-muted truncate">
              BANDEJA DEL RIVAL ({rivalPlayer?.name ?? '—'})
            </span>
          </div>

          {adrenalineTargeting && (
            <div className="flex items-center gap-1 shrink-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-safety text-cream font-mono text-[10px] font-bold uppercase tracking-wider animate-pulse">
                <Zap className="w-3 h-3" /> ROBAR
              </span>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setAdrenalineTargeting(false);
                }}
                className="p-1 rounded-[4px] bg-[#1B1D22] border border-[#434752] text-muted hover:text-cream transition-colors cursor-pointer"
                title="Cancelar robo"
                aria-label="Cancelar robo"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {slotIndexes.map((idx) => {
            const g = rivalGadgets[idx];
            if (!g) {
              return (
                <div
                  key={`rival-empty-${idx}`}
                  className="panel-recessed rounded-[4px] px-2 py-1.5 flex items-center justify-center"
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
                  className="rounded-[4px] px-2 py-1.5 bg-safety text-cream border-2 border-[#121316] shadow-tactileSm hover:bg-[#F36B16] active:translate-y-[2px] active:shadow-none flex items-center justify-center gap-1 transition-transform cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider truncate">
                    {meta.shortName}
                  </span>
                </button>
              );
            }

            return (
              <div
                key={`rival-slot-${idx}-${g}`}
                title={`${meta.name}: ${meta.description}`}
                className="rounded-[4px] px-2 py-1.5 bg-[#1B1D22] border border-[#383C46] flex items-center justify-center gap-1 min-w-0"
              >
                <Icon className="w-3.5 h-3.5 text-cream/80 shrink-0" strokeWidth={2.1} />
                <span className="font-mono text-[10px] uppercase tracking-wider text-cream/85 truncate">
                  {meta.shortName}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Status LEDs */}
      {hasAnyActiveLed && (
        <div className="shrink-0 flex flex-wrap items-center gap-1.5">
          {doubleOrNothingActive && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#2B1714] border border-wireRed font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B6B]">
              <span className="w-1.5 h-1.5 rounded-full bg-wireRed animate-led-urgent" />
              <Flame className="w-3 h-3" />
              <span>DOBLE x2</span>
            </div>
          )}
          {shieldActiveForMe && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#132926] border border-wireGreen font-mono text-[10px] font-bold uppercase tracking-wider text-wireGreen">
              <span className="w-1.5 h-1.5 rounded-full bg-wireGreen" />
              <Shield className="w-3 h-3" />
              <span>FUSIBLE ARMADO</span>
            </div>
          )}
          {rivalHandcuffed && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#2B2213] border border-wireMustard font-mono text-[10px] font-bold uppercase tracking-wider text-wireMustard">
              <span className="w-1.5 h-1.5 rounded-full bg-wireMustard" />
              <Lock className="w-3 h-3" />
              <span>2x TURNO</span>
            </div>
          )}
        </div>
      )}

      {/* Your 3 Vertical Physical Hardware Slots */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="shrink-0 flex items-center justify-between mb-2">
          <div className="inline-flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-safety" />
            <span className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-cream">
              TUS GADGETS ({myGadgets.length}/{MAX_GADGET_SLOTS})
            </span>
          </div>
          <span
            className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
              isMyTurn && canUseGadgets ? 'text-safety' : 'text-muted'
            }`}
          >
            {isMyTurn && canUseGadgets ? 'ACTIVO' : 'EN ESPERA'}
          </span>
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-2.5 justify-center">
          {slotIndexes.map((idx) => {
            const gadget = myGadgets[idx];
            const slotCode = `0${idx + 1}`;

            if (!gadget) {
              return (
                <div
                  key={`my-empty-${idx}`}
                  className="flex-1 min-h-[76px] max-h-[120px] panel-recessed rounded-[6px] px-3 py-2 flex items-center justify-center gap-2.5 text-center"
                >
                  <span className="font-mono text-xs text-[#454954] tracking-widest">
                    SLOT {slotCode}
                  </span>
                  <span className="text-[#363942]">•</span>
                  <span className="font-mono text-xs uppercase tracking-[0.16em] text-[#5B606E]">
                    VACÍO
                  </span>
                </div>
              );
            }

            const Icon = GADGET_ICONS[gadget];
            const meta = GADGET_META[gadget];
            const accent = GADGET_ACCENTS[gadget];
            const disabledReason = getDisabledReason(gadget);
            const isDisabled = disabledReason !== null;
            const isSelectedAdrenaline = gadget === 'adrenaline' && adrenalineTargeting;
            const isHovered = hoveredSlot === idx;

            return (
              <div
                key={`my-slot-${idx}-${gadget}`}
                onMouseEnter={() => setHoveredSlot(idx)}
                onMouseLeave={() => setHoveredSlot((curr) => (curr === idx ? null : curr))}
                className="flex-1 min-h-[78px] max-h-[120px] relative"
              >
                <button
                  type="button"
                  disabled={isDisabled}
                  onFocus={() => setHoveredSlot(idx)}
                  onBlur={() => setHoveredSlot((curr) => (curr === idx ? null : curr))}
                  onClick={() => handleMyGadgetClick(gadget)}
                  aria-label={`${meta.name}: ${meta.description}`}
                  className={[
                    'relative w-full h-full rounded-[6px] border-2 text-left flex items-stretch overflow-hidden transition-colors duration-150 select-none',
                    isSelectedAdrenaline
                      ? 'bg-[#362012] border-safety shadow-tactileOrange'
                      : isDisabled
                        ? 'bg-[#1D1F24] border-[#121316] opacity-75 cursor-not-allowed'
                        : 'bg-panelLight border-[#121316] shadow-tactileSm hover:bg-[#353942] hover:border-safety/80 active:translate-y-[2px] active:shadow-none cursor-pointer',
                  ].join(' ')}
                >
                  {/* Sliding Left Icon Column */}
                  <motion.div
                    layout
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={[
                      'flex items-center justify-center shrink-0 transition-colors',
                      isHovered
                        ? 'w-14 bg-[#17191E] border-r-2 border-[#111215] px-2'
                        : 'w-full px-3.5 gap-3',
                    ].join(' ')}
                  >
                    <motion.div
                      layout
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={[
                        'rounded-[6px] border-2 flex items-center justify-center shrink-0',
                        isHovered ? 'w-10 h-10' : 'w-11 h-11',
                        accent.iconBox,
                      ].join(' ')}
                    >
                      <Icon
                        className={isHovered ? 'w-5 h-5' : 'w-6 h-6'}
                        strokeWidth={2.2}
                      />
                    </motion.div>

                    {/* Default centered/balanced label when NOT hovered */}
                    {!isHovered && (
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-display text-base uppercase tracking-wide text-cream leading-tight truncate">
                            {meta.shortName}
                          </div>
                          <div className="font-mono text-[11px] uppercase tracking-wider mt-0.5 truncate text-muted">
                            {isSelectedAdrenaline
                              ? 'ELIGE ARRIBA'
                              : disabledReason
                                ? disabledReason
                                : 'PASA EL RATÓN O PULSA'}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[4px] border ${accent.badge}`}
                        >
                          {meta.badge}
                        </span>
                      </div>
                    )}
                  </motion.div>

                  {/* Expanding Integrated Explanation Box on Hover/Focus */}
                  <AnimatePresence initial={false}>
                    {isHovered && (
                      <motion.div
                        key="desc-box"
                        initial={{ opacity: 0, x: 24 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 16 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="flex-1 min-w-0 bg-[#141518]/95 px-3 py-2 flex flex-col justify-center gap-1 overflow-hidden"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-display text-xs sm:text-sm uppercase tracking-wide text-cream truncate">
                            {meta.name}
                          </span>
                          <span
                            className={`shrink-0 font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[3px] border ${accent.badge}`}
                          >
                            {meta.badge}
                          </span>
                        </div>

                        <p className="font-sans text-xs sm:text-[13px] leading-snug text-cream/90 line-clamp-2">
                          {meta.description}
                        </p>

                        <div
                          className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                            isSelectedAdrenaline
                              ? 'text-safety'
                              : !isDisabled
                                ? 'text-safety'
                                : 'text-muted'
                          }`}
                        >
                          {isSelectedAdrenaline
                            ? '↑ ELIGE UN GADGET DEL RIVAL ARRIBA'
                            : !isDisabled
                              ? '► PULSA PARA ACTIVAR'
                              : disabledReason}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
