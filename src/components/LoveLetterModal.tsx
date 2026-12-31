import React, { useState } from 'react';
import { Heart, RotateCcw, X } from 'lucide-react';
import { LoveLetterContent } from '../types/museum';

interface LoveLetterModalProps {
  letter: LoveLetterContent;
  fromName: string;
  toName: string;
  anniversaryDate: string;
  onClose: () => void;
  onReplay?: () => void;
}

interface FloatingHeart {
  id: number;
  leftPct: number;
  tx: string;
}

export const LoveLetterModal: React.FC<LoveLetterModalProps> = ({
  letter,
  fromName,
  toName,
  anniversaryDate,
  onClose,
  onReplay,
}) => {
  const [hearts, setHearts] = useState<FloatingHeart[]>([]);

  const triggerHearts = () => {
    const burst = Array.from({ length: 6 }).map((_, i) => ({
      id: Date.now() + i,
      leftPct: 60 + Math.random() * 28,
      tx: `${Math.round((Math.random() - 0.5) * 80)}px`,
    }));
    setHearts((prev) => [...prev, ...burst]);
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((h) => !burst.some((b) => b.id === h.id)));
    }, 1500);
  };

  const paragraphs = letter.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14070c]/84 p-3 sm:p-6 pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-label="A letter for you"
      onClick={onClose}
    >
      <div
        className="animate-paper-reveal relative max-h-[88dvh] w-full max-w-[660px] overflow-y-auto museum-scroll rounded-sm border border-[#d6c7ae] bg-[#fbf5e8] px-5 py-7 sm:px-12 sm:py-11 text-[#24191c] shadow-[0_30px_90px_rgba(8,2,5,0.65)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close letter"
          className="absolute right-3 top-3 sm:right-4 sm:top-4 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#6e5a60] hover:bg-[#efe6d4] hover:text-[#24191c] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Museum Correspondence Crest (matching video 00:19) */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 border-b border-[#dfd3bc] pb-4 sm:pb-5 pr-10">
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-[#c9b796] bg-[#f4ebda] font-editorial text-sm font-medium tracking-wider text-[#6e1f3a]">
            M<span className="mx-0.5 text-[#c5a059]">|</span>U
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#5c4840]">
              The Museum of Us
            </div>
            <div className="mt-0.5 text-[11px] text-[#7c6a60]">
              Private Correspondence · No. 01
              {anniversaryDate ? ` · ${anniversaryDate}` : ''}
            </div>
          </div>
        </div>

        <div className="mt-6 sm:mt-7">
          <div className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#8b2c49]">
            {letter.kicker || 'A little piece of forever'}
          </div>
          <h2 className="mt-2 font-editorial text-3xl sm:text-[2.85rem] leading-[1.08] font-medium text-[#1f1518] text-balance">
            {letter.heading || 'To my favorite person.'}
          </h2>

          <div className="mt-5 sm:mt-7 space-y-4 sm:space-y-5 font-editorial text-[1.12rem] sm:text-[1.28rem] leading-[1.65] text-[#2e2226] max-w-[60ch]">
            <p className="italic text-[#4a1829]">{letter.salutation || `Dearest ${toName},`}</p>
            {paragraphs.map((para, idx) => (
              <p
                key={idx}
                className={
                  idx === 0
                    ? 'first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:font-editorial first-letter:text-4xl sm:first-letter:text-5xl first-letter:leading-none first-letter:text-[#6e1f3a]'
                    : undefined
                }
              >
                {para}
              </p>
            ))}

            <div className="pt-4">
              <p className="font-editorial text-2xl italic text-[#4a1829]">
                {letter.closing || 'Always yours, ♡'}
              </p>
              <p className="mt-2 font-editorial text-xl text-[#5a454b]">
                {letter.signature || 'With all my love'}
                {fromName ? ` — ${fromName}` : ''}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#dfd3bc] pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-[#7c6a60]">
              For {toName || 'you'} · From {fromName || 'me'}
            </span>
            {onReplay && (
              <button
                type="button"
                onClick={onReplay}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-sm border border-[#c9b796] bg-[#f4ebda] px-3.5 py-1.5 text-xs font-medium text-[#5c1e34] hover:bg-[#ebd9c1] active:scale-95 transition-all whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Replay from Start
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={triggerHearts}
            aria-label="Send a heart"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#7c2240] text-[#fbf5e8] shadow-sm hover:bg-[#641932] active:scale-95 transition-all shrink-0"
          >
            <Heart className="h-5 w-5 fill-current" />
          </button>
        </div>

        {/* Rising hearts burst */}
        {hearts.map((h) => (
          <span
            key={h.id}
            style={
              {
                left: `${h.leftPct}%`,
                bottom: '68px',
                '--tx': h.tx,
              } as React.CSSProperties
            }
            className="animate-heart-float pointer-events-none fixed z-50 text-xl text-[#b6335c]"
            aria-hidden="true"
          >
            ♥
          </span>
        ))}
      </div>
    </div>
  );
};
