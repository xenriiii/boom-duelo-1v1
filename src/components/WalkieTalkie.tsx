import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp, Radio } from 'lucide-react';
import { TAUNT_PRESETS, type TauntMessage } from '../types/game';

export interface WalkieTalkieProps {
  lastTaunt?: TauntMessage;
  currentPlayerId: string;
  onSendTaunt: (text: string) => void;
  playClick: () => void;
}

const COOLDOWN_MS = 3000;
const BANNER_VISIBLE_MS = 4000;

export const WalkieTalkie: React.FC<WalkieTalkieProps> = ({
  lastTaunt,
  currentPlayerId,
  onSendTaunt,
  playClick,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState<number>(0);
  const [visibleTaunt, setVisibleTaunt] = useState<TauntMessage | null>(null);

  const lastSeenTauntIdRef = useRef<string | null>(null);
  const isInitialMountRef = useRef(true);

  // Manage incoming taunt banner visibility (4s window)
  useEffect(() => {
    if (!lastTaunt) return;

    const isFreshOnMount =
      isInitialMountRef.current && Date.now() - lastTaunt.timestamp < BANNER_VISIBLE_MS;
    const isNewArrival =
      !isInitialMountRef.current && lastTaunt.id !== lastSeenTauntIdRef.current;

    isInitialMountRef.current = false;
    lastSeenTauntIdRef.current = lastTaunt.id;

    if (!isFreshOnMount && !isNewArrival) return;

    setVisibleTaunt(lastTaunt);

    const remaining = isFreshOnMount
      ? Math.max(500, BANNER_VISIBLE_MS - (Date.now() - lastTaunt.timestamp))
      : BANNER_VISIBLE_MS;

    const timer = window.setTimeout(() => {
      setVisibleTaunt((current) => (current?.id === lastTaunt.id ? null : current));
    }, remaining);

    return () => window.clearTimeout(timer);
  }, [lastTaunt]);

  // Smooth local 3-second cooldown ticker
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownRemainingMs(0);
      return;
    }

    const tick = () => {
      const left = Math.max(0, cooldownUntil - Date.now());
      setCooldownRemainingMs(left);
      if (left <= 0) {
        setCooldownUntil(0);
      }
    };

    tick();
    const interval = window.setInterval(tick, 100);
    return () => window.clearInterval(interval);
  }, [cooldownUntil]);

  const isOnCooldown = cooldownRemainingMs > 0;
  const cooldownPct = isOnCooldown ? (cooldownRemainingMs / COOLDOWN_MS) * 100 : 0;

  const handleSend = (text: string) => {
    if (isOnCooldown) return;
    playClick();
    setCooldownUntil(Date.now() + COOLDOWN_MS);
    setCooldownRemainingMs(COOLDOWN_MS);
    onSendTaunt(text);
  };

  return (
    <section className="shrink-0 panel-bevel-sm rounded-[6px] overflow-hidden">
      {/* Slim live incoming / outgoing transmission strip */}
      <AnimatePresence>
        {visibleTaunt && (
          <motion.div
            key={visibleTaunt.id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-b-2 border-[#121316]"
          >
            <div
              className={[
                'px-2.5 py-1.5 flex items-center justify-between gap-2',
                visibleTaunt.fromPlayerId === currentPlayerId
                  ? 'bg-[#2C2014] text-cream'
                  : 'bg-[#2E1616] text-cream',
              ].join(' ')}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={[
                    'px-1.5 py-0.5 rounded-[3px] font-mono text-[9px] font-bold uppercase tracking-widest border border-[#121316] shrink-0',
                    visibleTaunt.fromPlayerId === currentPlayerId
                      ? 'bg-safety text-cream'
                      : 'bg-wireRed text-cream',
                  ].join(' ')}
                >
                  TX
                </span>
                <p className="font-mono text-xs truncate">
                  <span className="font-bold text-cream">{visibleTaunt.fromPlayerName}:</span>{' '}
                  <span className="text-[#FFD166]">"{visibleTaunt.text}"</span>
                </p>
              </div>

              {/* Animated analog signal bars */}
              <div className="flex items-end gap-[2px] h-3.5 shrink-0" aria-hidden="true">
                {[0.45, 0.85, 0.6, 1].map((peak, idx) => (
                  <motion.span
                    key={idx}
                    animate={{ scaleY: [0.3, peak, 0.4, 0.95, 0.35] }}
                    transition={{
                      duration: 0.65,
                      repeat: Infinity,
                      delay: idx * 0.08,
                      ease: 'easeInOut',
                    }}
                    style={{ originY: 1 }}
                    className={[
                      'w-[2.5px] h-full rounded-[1px]',
                      visibleTaunt.fromPlayerId === currentPlayerId
                        ? 'bg-safety'
                        : 'bg-wireRed',
                    ].join(' ')}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact transceiver header strip */}
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 bg-[#1D1F24]">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded-[4px] bg-[#141518] border border-[#353841] flex items-center justify-center shrink-0">
            <Radio
              className={[
                'w-3 h-3',
                visibleTaunt ? 'text-safety animate-pulse' : 'text-wireMustard',
              ].join(' ')}
            />
          </div>
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-cream truncate">
            WALKIE // CH-04
          </span>
          <span
            className={[
              'w-2 h-2 rounded-full shrink-0',
              isOnCooldown ? 'bg-wireMustard' : 'bg-wireGreen',
            ].join(' ')}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOnCooldown && (
            <div className="flex items-center gap-1.5">
              <div className="w-12 h-1.5 panel-recessed rounded-full overflow-hidden">
                <div
                  className="h-full bg-wireMustard transition-[width] duration-75"
                  style={{ width: `${cooldownPct}%` }}
                />
              </div>
              <span className="font-mono text-[10px] text-wireMustard tabular-nums">
                {(cooldownRemainingMs / 1000).toFixed(1)}s
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              playClick();
              setExpanded((prev) => !prev);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-panelLight border border-[#121316] text-muted hover:text-cream font-mono text-[10px] uppercase tracking-wider cursor-pointer"
            aria-expanded={expanded}
          >
            <span>PTT</span>
            {expanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>
        </div>
      </div>

      {/* Compact 2-column grid of the 5 preset taunt buttons */}
      {expanded && (
        <div className="p-2 bg-panel border-t border-[#141518]">
          <div className="grid grid-cols-2 gap-1.5">
            {TAUNT_PRESETS.map((preset, idx) => (
              <button
                key={preset}
                type="button"
                disabled={isOnCooldown}
                onClick={() => handleSend(preset)}
                className={[
                  'px-2 py-1.5 rounded-[4px] border-2 border-[#121316] font-mono text-xs leading-tight truncate transition-transform duration-75 select-none text-left',
                  idx === TAUNT_PRESETS.length - 1 ? 'col-span-2 text-center' : '',
                  isOnCooldown
                    ? 'bg-[#1D1F24] text-muted/60 cursor-not-allowed translate-y-[1px]'
                    : 'bg-panelLight text-cream shadow-tactileSm hover:bg-[#3A3E47] hover:border-safety active:translate-y-[2px] active:shadow-none cursor-pointer',
                ].join(' ')}
              >
                "{preset}"
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
