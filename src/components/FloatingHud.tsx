import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { PORTFOLIO_CONFIG } from '../config/portfolio';
import { useTbilisiClock } from '../hooks/useTbilisiClock';

interface FloatingHudProps {
  visible: boolean;
  onOpenScreen: () => void;
}

/**
 * Minimal Apple-style floating HUD shown over the 3D desk room:
 * - Top-left name tag, role tag, and live Tbilisi local clock (no pill chrome)
 * - Subtle bottom-center button to zoom directly into the MacBook screen
 * Uses crisp translucent white fill without CSS backdrop-filter so WebGL stays
 * responsive even on software renderers.
 */
export function FloatingHud({ visible, onOpenScreen }: FloatingHudProps) {
  const tbilisiTime = useTbilisiClock(true);

  return (
    <AnimatePresence>
      {visible && (
        <>
          <motion.header
            key="floating-hud-top"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed top-4 left-4 right-4 z-20 flex items-start justify-start sm:top-6 sm:left-6 sm:right-auto"
          >
            <div className="pointer-events-auto max-w-full rounded-[12px] border border-black/[0.1] bg-white/95 px-4 py-2.5 shadow-[0_4px_18px_rgba(0,0,0,0.12)] sm:px-5 sm:py-3">
              <p className="truncate text-sm font-semibold tracking-tight text-[#1d1d1f] sm:text-[15px]">
                {PORTFOLIO_CONFIG.profile.name}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6e6e73]">
                <span className="truncate">{PORTFOLIO_CONFIG.profile.role}</span>
                <span aria-hidden="true">·</span>
                <time
                  className="tabular-nums whitespace-nowrap shrink-0"
                  aria-label={`Local time in Tbilisi: ${tbilisiTime}`}
                >
                  {PORTFOLIO_CONFIG.profile.timezoneLabel} {tbilisiTime}
                </time>
              </div>
            </div>
          </motion.header>

          <motion.div
            key="floating-hud-bottom"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex flex-col items-center gap-2 px-4 sm:bottom-7"
          >
            <button
              type="button"
              onClick={onOpenScreen}
              className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#1d1d1f] px-5 py-2.5 text-sm font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.22)] transition-colors hover:bg-[#323236] active:scale-[0.99] whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">{PORTFOLIO_CONFIG.hud.openScreenLabel}</span>
              <span className="sm:hidden">{PORTFOLIO_CONFIG.hud.openScreenMobileLabel}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            <p className="hidden rounded-[8px] border border-black/[0.06] bg-white/92 px-2.5 py-0.5 text-xs text-[#3a3a3d] shadow-[0_2px_8px_rgba(0,0,0,0.08)] sm:block">
              {PORTFOLIO_CONFIG.hud.hintText}
            </p>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
