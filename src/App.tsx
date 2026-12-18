import { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { type PortfolioSectionId } from './config/portfolio';
import { transitionSceneMode, type SceneMode } from './scene/cameraMath';
import { getWebGlCapabilities } from './utils/webgl';
import { PortfolioScene } from './scene/components/PortfolioScene';
import { IntroOverlay } from './components/IntroOverlay';
import { FloatingHud } from './components/FloatingHud';
import { ScreenOverlay } from './components/ScreenOverlay';
import { ReviewsOverlay } from './components/ReviewsOverlay';
import { SceneErrorBoundary } from './components/SceneErrorBoundary';

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function App() {
  const webgl = useMemo(() => getWebGlCapabilities(), []);
  const [webglFailed, setWebglFailed] = useState(false);
  const canRender3D = webgl.supported && !webglFailed;

  const [mode, setMode] = useState<SceneMode>(() => {
    if (!webgl.supported) return 'screen';
    return shouldAutostart() ? 'room' : 'intro';
  });
  const [sceneReady, setSceneReady] = useState(() => !webgl.supported);
  const [activeSection, setActiveSection] = useState<PortfolioSectionId>('about');
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);

  // Sync live OS reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Safety timeout so START never remains disabled if a slow device delays first frame
  useEffect(() => {
    if (sceneReady) return;
    const id = window.setTimeout(() => setSceneReady(true), 2000);
    return () => window.clearTimeout(id);
  }, [sceneReady]);

  // Expose active scene mode on body for clean automated state checks
  useEffect(() => {
    document.body.dataset.sceneMode = mode;
  }, [mode]);

  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleStart = useCallback(() => setMode((m) => transitionSceneMode(m, 'START')), []);
  const handleDollyComplete = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'DOLLY_DONE')),
    [],
  );
  const handleOpenScreen = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'OPEN_SCREEN')),
    [],
  );
  const handleZoomInComplete = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'ZOOM_IN_DONE')),
    [],
  );
  const handleCloseScreen = useCallback(() => {
    if (!canRender3D) return;
    setMode((m) => transitionSceneMode(m, 'CLOSE_SCREEN'));
  }, [canRender3D]);
  const handleZoomOutComplete = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'ZOOM_OUT_DONE')),
    [],
  );
  const handleOpenNotes = useCallback(() => {
    if (!canRender3D) {
      setMode('notes');
      return;
    }
    setMode((m) => transitionSceneMode(m, 'OPEN_NOTES'));
  }, [canRender3D]);
  const handleNoteZoomInComplete = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'ZOOM_NOTE_IN_DONE')),
    [],
  );
  const handleCloseNotes = useCallback(() => {
    if (!canRender3D) {
      setMode('screen');
      return;
    }
    setMode((m) => transitionSceneMode(m, 'CLOSE_NOTES'));
  }, [canRender3D]);
  const handleNoteZoomOutComplete = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'ZOOM_NOTE_OUT_DONE')),
    [],
  );
  const handleUserInteract = useCallback(
    () => setMode((m) => transitionSceneMode(m, 'USER_INTERACT')),
    [],
  );
  const handleWebGlError = useCallback(() => {
    setWebglFailed(true);
    setSceneReady(true);
    setMode((m) => (m === 'notes' || m === 'zoomingToNote' ? 'notes' : 'screen'));
  }, []);

  // ESC returns from the zoomed-in MacBook screen or Review notepad back to the desk
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMode((m) => {
        if (m === 'notes' || m === 'zoomingToNote') {
          return canRender3D ? transitionSceneMode(m, 'CLOSE_NOTES') : 'screen';
        }
        return canRender3D ? transitionSceneMode(m, 'CLOSE_SCREEN') : m;
      });
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canRender3D]);

  const showIntro = mode === 'intro' && canRender3D;
  const showHud = canRender3D && (mode === 'room' || mode === 'dolly');
  const showNotes = mode === 'notes';
  const showScreen = mode === 'screen' || (!canRender3D && !showNotes);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-full w-full overflow-hidden bg-[#f4f5f7]">
        {canRender3D && (
          <SceneErrorBoundary onError={handleWebGlError}>
            <PortfolioScene
              mode={mode}
              isSoftwareGl={webgl.isSoftwareGl}
              reducedMotion={reducedMotion}
              onSceneReady={handleSceneReady}
              onOpenScreen={handleOpenScreen}
              onOpenNotes={handleOpenNotes}
              onDollyComplete={handleDollyComplete}
              onZoomInComplete={handleZoomInComplete}
              onZoomOutComplete={handleZoomOutComplete}
              onNoteZoomInComplete={handleNoteZoomInComplete}
              onNoteZoomOutComplete={handleNoteZoomOutComplete}
              onUserInteract={handleUserInteract}
              onContextLost={handleWebGlError}
            />
          </SceneErrorBoundary>
        )}

        <IntroOverlay visible={showIntro} ready={sceneReady} onStart={handleStart} />
        <FloatingHud visible={showHud} onOpenScreen={handleOpenScreen} />
        <ScreenOverlay
          visible={showScreen}
          canReturnToRoom={canRender3D}
          isSoftwareGl={webgl.isSoftwareGl}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onOpenNotes={handleOpenNotes}
          onBack={handleCloseScreen}
        />
        <ReviewsOverlay
          visible={showNotes}
          canReturnToRoom={canRender3D}
          onBack={handleCloseNotes}
        />
      </div>
    </MotionConfig>
  );
}
