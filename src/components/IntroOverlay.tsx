import { AnimatePresence, motion } from 'framer-motion';
import { PORTFOLIO_CONFIG } from '../config/portfolio';

interface IntroOverlayProps {
  visible: boolean;
  ready: boolean;
  onStart: () => void;
}

/**
 * Dark minimal full-screen "START" curtain introducing Aleksandre Shanidze
 * with a clean loading indicator while the 3D studio finishes initializing.
 */
export function IntroOverlay({ visible, ready, onStart }: IntroOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="intro-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#09090b] px-6 text-center text-white"
          role="region"
          aria-label="Welcome"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="flex max-w-lg flex-col items-center"
          >
            <h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl text-balance">
              {PORTFOLIO_CONFIG.profile.name}
            </h1>
            <p className="mt-3 text-sm font-normal tracking-wide text-white/60 sm:text-base">
              {PORTFOLIO_CONFIG.profile.role}
            </p>

            <div className="mt-10 flex min-h-[60px] flex-col items-center justify-center">
              {ready ? (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  onClick={onStart}
                  className="min-h-[46px] rounded-[12px] bg-white px-10 py-3 text-sm font-semibold tracking-[0.1em] text-[#09090b] transition-colors hover:bg-[#e5e5ea] active:scale-[0.99] whitespace-nowrap shrink-0"
                >
                  {PORTFOLIO_CONFIG.intro.ctaLabel}
                </motion.button>
              ) : (
                <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
                  <div className="h-[2px] w-36 overflow-hidden rounded-full bg-white/15">
                    <motion.div
                      className="h-full w-1/2 bg-white"
                      initial={{ x: '-100%' }}
                      animate={{ x: '200%' }}
                      transition={{
                        repeat: Infinity,
                        duration: 1.15,
                        ease: 'easeInOut',
                      }}
                    />
                  </div>
                  <span className="text-xs tracking-wide text-white/50">
                    {PORTFOLIO_CONFIG.intro.loadingLabel}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
