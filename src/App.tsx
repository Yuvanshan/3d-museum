import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CreatorStudioModal } from './components/CreatorStudioModal';
import { FinaleOverlay } from './components/FinaleOverlay';
import { LoveLetterModal } from './components/LoveLetterModal';
import { ShareSuccessModal } from './components/ShareSuccessModal';
import {
  buildShareUrl,
  fetchMuseumById,
  fetchMuseumStats,
  formatRemainingTime,
  getSavedLinks,
  MuseumApiError,
} from './lib/api';
import { musicEngine } from './lib/musicEngine';
import { createDemoMuseum } from './lib/sampleArt';
import { FinaleProjection, MuseumViewport } from './scene/MuseumViewport';
import { MuseumData, SceneChapter } from './types/museum';

type LoadState =
  | { status: 'ready' }
  | { status: 'loading' }
  | { status: 'expired'; message: string; expiresAt?: string }
  | { status: 'not_found'; message: string };

export default function App() {
  const [museum, setMuseum] = useState<MuseumData>(() => createDemoMuseum());
  const [loadState, setLoadState] = useState<LoadState>({ status: 'ready' });

  const [chapter, setChapter] = useState<SceneChapter>('opening');
  const [openingStep, setOpeningStep] = useState<number>(0);
  const [focusedFrameIndex, setFocusedFrameIndex] = useState<number | null>(null);
  const [autoTour, setAutoTour] = useState<boolean>(false);

  const [noCount, setNoCount] = useState<number>(0);
  const [finaleAccepted, setFinaleAccepted] = useState<boolean>(false);
  const [celebrationTrigger, setCelebrationTrigger] = useState<number>(0);
  const [replayTrigger, setReplayTrigger] = useState<number>(0);
  const [finaleProj, setFinaleProj] = useState<FinaleProjection | null>(null);

  const [letterOpen, setLetterOpen] = useState<boolean>(false);
  const [creatorOpen, setCreatorOpen] = useState<boolean>(false);
  const [shareModal, setShareModal] = useState<{
    title: string;
    toName: string;
    shareUrl: string;
    expiresAt: string;
  } | null>(null);

  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [uiVisible, setUiVisible] = useState<boolean>(true);
  const [musicPlaying, setMusicPlaying] = useState<boolean>(false);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);
  const [totalCreated, setTotalCreated] = useState<number | null>(null);

  // Load museum from URL param `?museum=<id>` if present
  const loadMuseumById = useCallback(async (id: string) => {
    setLoadState({ status: 'loading' });
    try {
      const loaded = await fetchMuseumById(id);
      setMuseum(loaded);
      setChapter('opening');
      setOpeningStep(0);
      setFocusedFrameIndex(null);
      setAutoTour(false);
      setNoCount(0);
      setFinaleAccepted(false);
      setLetterOpen(false);
      setLoadState({ status: 'ready' });
      musicEngine.setMood(loaded.musicMood);
      musicEngine.setCustomAudio(loaded.customAudioDataUrl || null);
    } catch (err) {
      if (err instanceof MuseumApiError && err.code === 'expired') {
        setLoadState({
          status: 'expired',
          message: err.message,
          expiresAt: err.expiresAt,
        });
      } else if (err instanceof MuseumApiError && err.code === 'not_found') {
        setLoadState({
          status: 'not_found',
          message: err.message,
        });
      } else {
        setLoadState({
          status: 'not_found',
          message: 'Could not open this museum link right now.',
        });
      }
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('museum');
    if (id && id !== 'demo') {
      void loadMuseumById(id);
    }
  }, [loadMuseumById]);

  useEffect(() => {
    let active = true;
    fetchMuseumStats()
      .then((stats) => {
        if (active) setTotalCreated(stats.totalCreated);
      })
      .catch(() => {
        // Non-fatal counter load failure
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep musicEngine mood and uploaded custom track synced to the active museum
  useEffect(() => {
    musicEngine.setMood(museum.musicMood);
    musicEngine.setCustomAudio(museum.customAudioDataUrl || null);
  }, [museum.id, museum.musicMood, museum.customAudioDataUrl]);

  // Auto-advance the opening rose-giving cutscene softly (3.2s per caption)
  useEffect(() => {
    if (loadState.status !== 'ready' || chapter !== 'opening' || creatorOpen || letterOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (openingStep < 2) {
        setOpeningStep((s) => s + 1);
      } else {
        setChapter('gallery');
        setAutoTour(true);
      }
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [chapter, openingStep, loadState.status, creatorOpen, letterOpen]);

  // Keyboard shortcut: H to toggle HUD, Escape to close modals/photo zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setUiVisible((v) => !v);
      } else if (e.key === 'Escape') {
        if (letterOpen) setLetterOpen(false);
        else if (focusedFrameIndex !== null) setFocusedFrameIndex(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [letterOpen, focusedFrameIndex]);

  // Clean up music on unmount
  useEffect(() => {
    return () => {
      musicEngine.stop();
    };
  }, []);

  const toggleMusic = () => {
    if (musicPlaying) {
      musicEngine.stop();
      setMusicPlaying(false);
    } else {
      musicEngine.start(museum.musicMood, museum.customAudioDataUrl || null);
      setMusicPlaying(true);
    }
  };

  const handleAdvanceOpening = () => {
    if (!musicPlaying) {
      musicEngine.start(museum.musicMood, museum.customAudioDataUrl || null);
      setMusicPlaying(true);
    }
    musicEngine.playChime('rose');
    if (openingStep < 2) {
      setOpeningStep((s) => s + 1);
    } else {
      setChapter('gallery');
      setAutoTour(true);
    }
  };

  const handleChapterSwitch = (next: SceneChapter) => {
    setAutoTour(false);
    setFocusedFrameIndex(null);
    if (next === 'opening') {
      setOpeningStep(0);
    }
    setChapter(next);
  };

  const stepPhoto = (dir: -1 | 1) => {
    setAutoTour(false);
    if (chapter !== 'gallery') {
      setChapter('gallery');
      setFocusedFrameIndex(dir > 0 ? 0 : museum.photos.length - 1);
      return;
    }
    if (focusedFrameIndex === null) {
      setFocusedFrameIndex(dir > 0 ? 0 : museum.photos.length - 1);
      return;
    }
    const nextIdx = focusedFrameIndex + dir;
    if (nextIdx >= museum.photos.length) {
      setFocusedFrameIndex(null);
      setChapter('finale');
    } else if (nextIdx < 0) {
      setFocusedFrameIndex(null);
    } else {
      setFocusedFrameIndex(nextIdx);
    }
  };

  const handleYes = () => {
    musicEngine.playChime('yes');
    setFinaleAccepted(true);
    setChapter('celebration');
    setCelebrationTrigger((c) => c + 1);
  };

  const handleNo = () => {
    musicEngine.playChime('no');
    setNoCount((c) => Math.min(c + 1, 5));
  };

  const handleOpenLetter = () => {
    musicEngine.playChime('letter');
    setLetterOpen(true);
  };

  const handleReplay = () => {
    setLetterOpen(false);
    setCreatorOpen(false);
    setShareModal(null);
    setAutoTour(false);
    setFocusedFrameIndex(null);
    setNoCount(0);
    setFinaleAccepted(false);
    setOpeningStep(0);
    setChapter('opening');
    setReplayTrigger((r) => r + 1);
    musicEngine.playChime('rose');
    if (musicPlaying) {
      musicEngine.restart(museum.musicMood, museum.customAudioDataUrl || null);
    }
  };

  const handleCopyCurrentLink = async () => {
    if (museum.isDemo) return;
    const url = buildShareUrl(museum.id);
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleViewDemo = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('museum');
    window.history.replaceState({}, '', url.toString());
    const demo = createDemoMuseum();
    setMuseum(demo);
    musicEngine.setMood(demo.musicMood);
    musicEngine.setCustomAudio(null);
    setChapter('opening');
    setOpeningStep(0);
    setFocusedFrameIndex(null);
    setNoCount(0);
    setFinaleAccepted(false);
    setLetterOpen(false);
    setLoadState({ status: 'ready' });
  };

  const handleCreatedMuseum = (created: MuseumData, shareUrl: string, expiresAt: string) => {
    setCreatorOpen(false);
    setMuseum(created);
    setChapter('opening');
    setOpeningStep(0);
    setFocusedFrameIndex(null);
    setNoCount(0);
    setFinaleAccepted(false);
    setLetterOpen(false);
    setLoadState({ status: 'ready' });
    musicEngine.setMood(created.musicMood);
    musicEngine.setCustomAudio(created.customAudioDataUrl || null);

    const url = new URL(window.location.href);
    url.searchParams.set('museum', created.id);
    window.history.replaceState({}, '', url.toString());

    setTotalCreated((prev) => (prev !== null ? prev + 1 : 1));
    fetchMuseumStats()
      .then((stats) => setTotalCreated(stats.totalCreated))
      .catch(() => {});

    setShareModal({
      title: created.title,
      toName: created.toName,
      shareUrl,
      expiresAt,
    });
  };

  const focusedPhoto =
    chapter === 'gallery' && focusedFrameIndex !== null
      ? museum.photos[focusedFrameIndex] || null
      : null;

  const expiryMeta = !museum.isDemo ? formatRemainingTime(museum.expiresAt) : null;

  // Loading / Expired / Not Found full-screen states
  if (loadState.status === 'loading') {
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center bg-[#1b0c12] text-[#f7f3eb] p-6">
        <Loader2 className="h-7 w-7 animate-spin text-[#c5a059]" />
        <p className="mt-4 font-editorial text-2xl">Opening the museum doors...</p>
      </div>
    );
  }

  if (loadState.status === 'expired' || loadState.status === 'not_found') {
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center bg-[#1b0c12] px-6 text-center text-[#f7f3eb]">
        <div className="max-w-md space-y-4">
          <div className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#d6b676]">
            {loadState.status === 'expired' ? 'Link Expired' : 'Link Unavailable'}
          </div>
          <h1 className="font-editorial text-4xl font-medium text-[#fbf9f5]">
            {loadState.status === 'expired'
              ? 'This museum closed after 7 days.'
              : 'We could not find this museum.'}
          </h1>
          <p className="text-sm leading-relaxed text-[#d6c9bc]">
            {loadState.message} You can explore the sample museum or create a fresh one with 10 photos and wishes.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
            <button
              type="button"
              onClick={handleViewDemo}
              className="cursor-pointer rounded-md border border-[#f7f3eb]/20 px-5 py-2.5 text-xs font-medium text-[#f7f3eb] hover:bg-[#f7f3eb]/10 transition-colors"
            >
              View Sample Museum
            </button>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  handleViewDemo();
                  setCreatorOpen(true);
                }}
                className="cursor-pointer rounded-md bg-[#c5a059] px-5 py-2.5 text-xs font-semibold text-[#1e0d14] hover:bg-[#d6b676] transition-colors"
              >
                Create Your Own
              </button>
              {totalCreated !== null && (
                <span className="text-[11px] tabular-nums tracking-wide text-[#e5cea0]/85">
                  {totalCreated.toLocaleString()} {totalCreated === 1 ? 'person' : 'people'} created
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#1b0c12] select-none">
      {/* Dedicated Isolated 3D WebGL Canvas */}
      <MuseumViewport
        museum={museum}
        chapter={chapter}
        openingStep={openingStep}
        focusedFrameIndex={focusedFrameIndex}
        autoTour={autoTour}
        celebrationTrigger={celebrationTrigger}
        replayTrigger={replayTrigger}
        onChapterChange={(next) => {
          setChapter(next);
          if (next === 'finale') setAutoTour(false);
        }}
        onFrameSelect={setFocusedFrameIndex}
        onAutoTourChange={setAutoTour}
        onLetterOpen={handleOpenLetter}
        onFinaleProjection={setFinaleProj}
      />

      {/* Interactive Finale Wall Screen & Love Letter Desk Card */}
      {(chapter === 'finale' || chapter === 'celebration') && !letterOpen && !creatorOpen && (
        <FinaleOverlay
          projection={finaleProj}
          question={museum.finaleQuestion}
          successTitle={museum.finaleSuccessTitle}
          successSubtitle={museum.finaleSuccessSubtitle}
          noCount={noCount}
          accepted={finaleAccepted}
          onYes={handleYes}
          onNo={handleNo}
          onOpenLetter={handleOpenLetter}
        />
      )}

      {/* Top Minimal HUD (Top-Left: Show/Hide UI + Wordmark | Top-Right: Share + Create CTA) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 pt-safe pb-2">
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 min-w-0 pt-2 sm:pt-3">
          <button
            type="button"
            onClick={() => setUiVisible((v) => !v)}
            className="min-h-[38px] sm:min-h-[36px] cursor-pointer rounded-sm border border-[#e5d8c5]/35 bg-[#fbf9f5]/95 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#24161a] shadow-sm hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            {uiVisible ? 'Hide UI' : 'Show UI'}
          </button>
          {uiVisible && (
            <div className="hidden md:flex items-baseline gap-2.5 rounded-sm bg-[#1a0a10]/82 px-3.5 py-1.5 min-w-0">
              <span className="font-editorial text-lg font-medium tracking-tight text-[#fbf9f5] whitespace-nowrap truncate">
                {museum.title}
              </span>
              <span className="text-xs text-[#d6c9bc] whitespace-nowrap">
                {museum.fromName} &amp; {museum.toName}
                {expiryMeta ? ` · ${expiryMeta.label}` : ''}
              </span>
            </div>
          )}
        </div>

        {uiVisible && (
          <div className="pointer-events-auto flex items-start gap-1.5 sm:gap-2 shrink-0 pt-2 sm:pt-3">
            {!museum.isDemo && (
              <button
                type="button"
                onClick={() => void handleCopyCurrentLink()}
                className="inline-flex min-h-[38px] sm:min-h-[36px] cursor-pointer items-center gap-1.5 rounded-sm border border-[#c5a059]/50 bg-[#1a0a10]/90 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium text-[#e5cea0] hover:bg-[#2a121b] transition-colors whitespace-nowrap shrink-0"
              >
                {linkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{linkCopied ? 'Copied' : 'Copy Link'}</span>
                <span className="sm:hidden">{linkCopied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                onClick={() => {
                  setAutoTour(false);
                  setCreatorOpen(true);
                }}
                className="inline-flex min-h-[38px] sm:min-h-[36px] cursor-pointer items-center gap-1.5 rounded-sm bg-[#c5a059] px-3 sm:px-4 py-1.5 text-xs font-semibold text-[#1e0d14] shadow-sm hover:bg-[#d6b676] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Create Your Own</span>
                <span className="sm:hidden">Create</span>
              </button>
              {totalCreated !== null && (
                <span className="rounded-sm bg-[#1a0a10]/78 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium tabular-nums tracking-wide text-[#e5cea0] whitespace-nowrap">
                  {totalCreated.toLocaleString()} {totalCreated === 1 ? 'person' : 'people'} created
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Opening Cutscene Subtitle Card */}
      {chapter === 'opening' && !creatorOpen && !shareModal && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[88px] sm:bottom-24 z-20 flex justify-center px-3 sm:px-4 pb-safe">
          <button
            type="button"
            onClick={handleAdvanceOpening}
            className="animate-fade-up pointer-events-auto max-w-lg cursor-pointer rounded-sm border border-[#dfd2bb] bg-[#fbf7f0]/96 px-5 sm:px-7 py-2.5 sm:py-3 text-center font-editorial text-lg sm:text-2xl italic text-[#2a1a1f] shadow-[0_12px_36px_rgba(18,5,10,0.38)] hover:bg-white transition-colors"
          >
            {museum.openingLines[openingStep] || 'For you, always. ♡'}
          </button>
        </div>
      )}

      {/* Subtle gallery swipe hint on mobile when walking freely */}
      {chapter === 'gallery' && focusedFrameIndex === null && !creatorOpen && !letterOpen && uiVisible && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[86px] z-10 flex sm:hidden justify-center px-4 pb-safe">
          <span className="rounded-sm bg-[#1a0a10]/78 px-3 py-1 text-[11px] text-[#e5d8c5] tracking-wide">
            Swipe to walk · Tap a frame to read
          </span>
        </div>
      )}

      {/* Framed Photo Caption & Wish Card */}
      {focusedPhoto && !creatorOpen && !letterOpen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[86px] sm:bottom-24 z-20 flex justify-center px-2.5 sm:px-4 pb-safe">
          <div className="animate-fade-up pointer-events-auto flex w-full max-w-xl items-center gap-1.5 sm:gap-3 rounded-sm border border-[#c5a059]/35 bg-[#190b11]/94 px-2.5 py-2.5 sm:px-5 sm:py-3.5 text-center shadow-[0_16px_40px_rgba(0,0,0,0.5)]">
            <button
              type="button"
              onClick={() => stepPhoto(-1)}
              aria-label="Previous memory"
              className="flex h-11 w-10 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-sm text-[#e5cea0] hover:bg-[#f7f3eb]/10"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1 px-0.5 sm:px-1">
              <div className="font-editorial text-lg sm:text-xl italic text-[#fbf9f5] leading-tight">
                {focusedPhoto.title}
              </div>
              <p className="mt-0.5 text-xs sm:text-sm leading-snug text-[#e8dfd5]">
                {focusedPhoto.wish}
              </p>
            </div>
            <button
              type="button"
              onClick={() => stepPhoto(1)}
              aria-label="Next memory"
              className="flex h-11 w-10 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-sm text-[#e5cea0] hover:bg-[#f7f3eb]/10"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Compact & Mobile-Friendly) */}
      {uiVisible && (
        <div
          className="fixed bottom-0 sm:bottom-4 left-1/2 z-20 w-full sm:w-[min(820px,95vw)] -translate-x-1/2 pb-safe sm:pb-0 transition-transform duration-300 ease-out"
          style={{
            transform: dockOpen ? 'translate(-50%, 0)' : 'translate(-50%, calc(100% - 30px))',
          }}
        >
          {/* Collapse tab attached cleanly to top edge */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setDockOpen((o) => !o)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-t-sm border border-b-0 border-[#c5a059]/30 bg-[#1a0a10]/94 px-3 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-medium text-[#d6c9bc] hover:text-[#fbf9f5] transition-colors whitespace-nowrap"
            >
              {dockOpen ? (
                <>
                  <ChevronDown className="h-3 w-3" />
                  Hide Controls
                </>
              ) : (
                <>
                  <ChevronUp className="h-3 w-3" />
                  Show Controls
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-1.5 sm:gap-2 overflow-x-auto rounded-none sm:rounded-sm border-t sm:border border-[#c5a059]/35 bg-[#1a0a10]/95 px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-[0_14px_38px_rgba(0,0,0,0.55)]">
            {/* Chapter switcher (Letter reveals only via Continue after clicking YES) */}
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              {(
                [
                  { id: 'opening', label: 'Opening' },
                  { id: 'gallery', label: 'Gallery' },
                  { id: 'finale', label: 'Finale' },
                ] as const
              ).map((item) => {
                const active =
                  chapter === item.id || (item.id === 'finale' && chapter === 'celebration');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleChapterSwitch(item.id)}
                    className={`min-h-[38px] sm:min-h-[34px] cursor-pointer rounded-sm px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#6b1d39] text-[#fbf9f5]'
                        : 'text-[#d6c9bc] hover:bg-[#f7f3eb]/10 hover:text-[#fbf9f5]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Frame stepper & tour + audio */}
            <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => stepPhoto(-1)}
                aria-label="Previous photo"
                className="flex h-9 w-8 sm:h-8 sm:w-8 cursor-pointer items-center justify-center rounded-sm text-[#e8decb] hover:bg-[#f7f3eb]/10 shrink-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[40px] sm:min-w-[48px] text-center text-[11px] sm:text-xs text-[#d6c9bc] tabular-nums whitespace-nowrap shrink-0">
                {focusedFrameIndex !== null
                  ? `${String(focusedFrameIndex + 1).padStart(2, '0')}/${String(museum.photos.length).padStart(2, '0')}`
                  : chapter === 'gallery'
                    ? 'Walk'
                    : chapter === 'opening'
                      ? 'Intro'
                      : 'Room'}
              </span>
              <button
                type="button"
                onClick={() => stepPhoto(1)}
                aria-label="Next photo"
                className="flex h-9 w-8 sm:h-8 sm:w-8 cursor-pointer items-center justify-center rounded-sm text-[#e8decb] hover:bg-[#f7f3eb]/10 shrink-0"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <div className="mx-0.5 sm:mx-1 h-4 w-px bg-[#f7f3eb]/15 shrink-0" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  if (chapter !== 'gallery') setChapter('gallery');
                  setFocusedFrameIndex(null);
                  setAutoTour((t) => !t);
                }}
                aria-label={autoTour ? 'Pause tour' : 'Auto walk tour'}
                className="inline-flex min-h-[38px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-sm px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#e8decb] hover:bg-[#f7f3eb]/10 transition-colors whitespace-nowrap shrink-0"
              >
                {autoTour ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{autoTour ? 'Pause' : 'Walk'}</span>
              </button>

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Replay from beginning"
                title="Replay from beginning"
                className="inline-flex min-h-[38px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-sm px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#e5cea0] hover:bg-[#f7f3eb]/10 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Replay</span>
              </button>

              <button
                type="button"
                onClick={toggleMusic}
                aria-label={musicPlaying ? 'Mute music' : 'Play music'}
                className="inline-flex min-h-[38px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-sm px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#e5cea0] hover:bg-[#f7f3eb]/10 transition-colors whitespace-nowrap shrink-0"
              >
                {musicPlaying ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{musicPlaying ? 'Music On' : 'Music'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vintage Parchment Love Letter Modal */}
      {letterOpen && (
        <LoveLetterModal
          letter={museum.letter}
          fromName={museum.fromName}
          toName={museum.toName}
          anniversaryDate={museum.anniversaryDate}
          onClose={() => setLetterOpen(false)}
          onReplay={handleReplay}
        />
      )}

      {/* Full Museum Creator Studio */}
      {creatorOpen && (
        <CreatorStudioModal
          initialLinks={getSavedLinks()}
          onClose={() => setCreatorOpen(false)}
          onCreated={handleCreatedMuseum}
          onOpenExisting={(id) => {
            setCreatorOpen(false);
            const url = new URL(window.location.href);
            url.searchParams.set('museum', id);
            window.history.replaceState({}, '', url.toString());
            void loadMuseumById(id);
          }}
        />
      )}

      {/* Share Link Created Modal */}
      {shareModal && (
        <ShareSuccessModal
          title={shareModal.title}
          toName={shareModal.toName}
          shareUrl={shareModal.shareUrl}
          expiresAt={shareModal.expiresAt}
          onEnterMuseum={() => setShareModal(null)}
          onCreateAnother={() => {
            setShareModal(null);
            setCreatorOpen(true);
          }}
          onClose={() => setShareModal(null)}
        />
      )}
    </div>
  );
}
