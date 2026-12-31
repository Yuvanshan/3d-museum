import React, { useEffect, useState } from 'react';
import { FinaleProjection } from '../scene/MuseumViewport';
import { NO_BUTTON_PROMPTS } from '../types/museum';

interface FinaleOverlayProps {
  projection: FinaleProjection | null;
  question: string;
  successTitle: string;
  successSubtitle: string;
  noCount: number;
  accepted: boolean;
  onYes: () => void;
  onNo: () => void;
  onOpenLetter: () => void;
}

const CatDoodle: React.FC<{ mood: number }> = ({ mood }) => {
  // Cute minimal line-art cat doodle inspired by the video finale screen
  return (
    <svg viewBox="0 0 96 76" className="w-12 h-9 sm:w-16 sm:h-12 mx-auto" fill="none" aria-hidden="true">
      {/* Ears */}
      <path
        d="M24 30 L26 10 L42 22"
        stroke="#2a1f23"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M72 30 L70 10 L54 22"
        stroke="#2a1f23"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Head outline */}
      <path
        d="M24 30 C16 42 18 62 48 64 C78 62 80 42 72 30 C64 20 32 20 24 30 Z"
        fill="#fffaf7"
        stroke="#2a1f23"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Eyes */}
      {mood === 0 ? (
        <>
          <circle cx="37" cy="40" r="3" fill="#2a1f23" />
          <circle cx="59" cy="40" r="3" fill="#2a1f23" />
        </>
      ) : mood < 3 ? (
        <>
          <path d="M32 39 Q37 35 42 39" stroke="#2a1f23" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M54 39 Q59 35 64 39" stroke="#2a1f23" strokeWidth="2.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M32 37 L42 42" stroke="#2a1f23" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M64 37 L54 42" stroke="#2a1f23" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="37" cy="44" r="2.2" fill="#2a1f23" />
          <circle cx="59" cy="44" r="2.2" fill="#2a1f23" />
        </>
      )}
      {/* Blush */}
      <ellipse cx="29" cy="47" rx="5" ry="2.8" fill="#f3a6b8" opacity="0.65" />
      <ellipse cx="67" cy="47" rx="5" ry="2.8" fill="#f3a6b8" opacity="0.65" />
      {/* Little snout */}
      {mood === 0 ? (
        <path
          d="M44 47 Q48 51 52 47"
          stroke="#2a1f23"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M44 50 Q48 46 52 50"
          stroke="#2a1f23"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

const HeartHandsDoodle: React.FC = () => (
  <svg viewBox="0 0 110 80" className="w-16 h-11 sm:w-20 sm:h-14 mx-auto" fill="none" aria-hidden="true">
    {/* Stylized affectionate embrace / heart hands sketch */}
    <path
      d="M55 64 C38 51 24 41 24 27 C24 18 32 12 40 12 C46 12 51 16 55 22 C59 16 64 12 70 12 C78 12 86 18 86 27 C86 41 72 51 55 64 Z"
      fill="#fae3e8"
      stroke="#23181c"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    <path
      d="M36 46 C42 36 48 34 55 40 C62 34 68 36 74 46"
      stroke="#7a1f3c"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path d="M18 36 C12 29 14 21 20 19" stroke="#d9758d" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M92 36 C98 29 96 21 90 19" stroke="#d9758d" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const FinaleOverlay: React.FC<FinaleOverlayProps> = ({
  projection,
  question,
  successTitle,
  successSubtitle,
  noCount,
  accepted,
  onYes,
  onNo,
  onOpenLetter,
}) => {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024,
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isCompact = viewportWidth < 640;

  const promptText =
    noCount === 0
      ? question || NO_BUTTON_PROMPTS[0]
      : NO_BUTTON_PROMPTS[Math.min(noCount, NO_BUTTON_PROMPTS.length - 1)];

  // Escalating YES growth & NO shrink clamped safely on narrow mobile screens
  const maxYesScale = isCompact ? 1.52 : 2.05;
  const yesScale = Math.min(maxYesScale, 1 + noCount * (isCompact ? 0.12 : 0.22));
  const noScale = Math.max(isCompact ? 0.62 : 0.48, 1 - noCount * (isCompact ? 0.08 : 0.11));

  const screenStyle: React.CSSProperties =
    projection && projection.screen.visible && projection.screenWidthPx > (isCompact ? 180 : 220)
      ? {
          left: `${Math.min(viewportWidth - (isCompact ? 160 : 180), Math.max(isCompact ? 160 : 180, projection.screen.x))}px`,
          top: `${Math.max(isCompact ? 190 : 150, Math.min(projection.screen.y, isCompact ? 340 : 420))}px`,
          width: isCompact
            ? `min(92vw, ${Math.max(projection.screenWidthPx * 0.98, 290)}px)`
            : `${Math.min(Math.max(projection.screenWidthPx * 0.94, 300), 620)}px`,
          minHeight: isCompact
            ? '185px'
            : `${Math.min(Math.max(projection.screenHeightPx * 0.88, 180), 310)}px`,
          transform: 'translate(-50%, -50%)',
        }
      : {
          left: '50%',
          top: isCompact ? '32%' : '30%',
          width: 'min(540px, 92vw)',
          minHeight: isCompact ? '185px' : '230px',
          transform: 'translate(-50%, -50%)',
        };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* Illuminated Finale Question Screen synced to the 3D gold wall screen */}
      <div
        style={screenStyle}
        className="pointer-events-auto absolute flex flex-col items-center justify-center rounded-sm border border-[#e6d7be] bg-[#fffdfc] px-4 py-4 sm:px-6 sm:py-5 text-center shadow-[0_18px_50px_rgba(24,6,14,0.45)]"
      >
        {!accepted ? (
          <>
            <CatDoodle mood={noCount} />
            <h2 className="mt-2 font-editorial text-xl sm:text-3xl font-medium tracking-tight text-[#8b2847] leading-snug text-balance">
              {promptText}
              {noCount === 0 && <span className="ml-1.5 text-[#c84366]">♥</span>}
            </h2>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-4 w-full px-1">
              <button
                type="button"
                onClick={onYes}
                style={{
                  transform: `scale(${yesScale})`,
                  transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                  marginRight:
                    !isCompact && noCount > 1 ? `${Math.min(34, noCount * 8)}px` : '0px',
                }}
                className="min-h-[44px] cursor-pointer rounded-md bg-[#65c18c] px-6 sm:px-7 py-2.5 text-sm font-semibold tracking-wide text-white shadow-sm hover:bg-[#56b17c] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3c8d5e] whitespace-nowrap shrink-0"
              >
                YES
              </button>
              <button
                type="button"
                onClick={onNo}
                style={{
                  transform: `scale(${noScale})`,
                  transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className="min-h-[44px] cursor-pointer rounded-md bg-[#df6f6f] px-5 sm:px-6 py-2.5 text-sm font-semibold tracking-wide text-white shadow-sm hover:bg-[#cf5f5f] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a83e3e] whitespace-nowrap shrink-0"
              >
                NO
              </button>
            </div>
          </>
        ) : (
          <div className="animate-fade-up flex flex-col items-center">
            <HeartHandsDoodle />
            <h2 className="mt-1.5 font-editorial text-2xl sm:text-4xl font-semibold text-[#7d213f] text-balance">
              {successTitle}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5c454d] max-w-[34ch]">{successSubtitle}</p>
            <button
              type="button"
              onClick={onOpenLetter}
              className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-[#7c2240] px-7 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#fbf9f5] uppercase hover:bg-[#651a33] active:scale-95 transition-colors whitespace-nowrap shrink-0"
            >
              Continue
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
