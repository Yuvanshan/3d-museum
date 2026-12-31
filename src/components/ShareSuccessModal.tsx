import React, { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { formatRemainingTime } from '../lib/api';

interface ShareSuccessModalProps {
  title: string;
  toName: string;
  shareUrl: string;
  expiresAt: string;
  onEnterMuseum: () => void;
  onCreateAnother: () => void;
  onClose: () => void;
}

export const ShareSuccessModal: React.FC<ShareSuccessModalProps> = ({
  title,
  toName,
  shareUrl,
  expiresAt,
  onEnterMuseum,
  onCreateAnother,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const expiryInfo = formatRemainingTime(expiresAt);
  const formattedDate = new Date(expiresAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      const input = document.getElementById('museum-share-url-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12060b]/84 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share your museum"
    >
      <div className="animate-paper-reveal relative w-full max-w-[520px] rounded-md border border-[#c5a059]/40 bg-[#1f0d15] p-7 text-[#f7f3eb] shadow-[0_30px_90px_rgba(0,0,0,0.7)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-[#cbbcaf] hover:bg-[#f7f3eb]/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#d6b676]">
          Ready to share
        </div>
        <h2 className="mt-1.5 font-editorial text-3xl font-medium text-[#fbf9f5]">
          {title}
        </h2>
        <p className="mt-1 text-sm text-[#d6c9bc]">
          Send this link to {toName || 'your favorite person'}. It will stay active for 7 days and expire on{' '}
          <span className="text-[#fbf9f5] tabular-nums">{formattedDate}</span> ({expiryInfo.label}).
        </p>

        <div className="mt-5 flex items-center gap-2">
          <input
            id="museum-share-url-input"
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-sm border border-[#f7f3eb]/20 bg-[#14070d] px-3 py-2.5 text-xs text-[#f7f3eb] focus:border-[#c5a059] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm bg-[#c5a059] px-4 py-2.5 text-xs font-semibold text-[#1e0d14] hover:bg-[#d6b676] transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#f7f3eb]/12 pt-5">
          <button
            type="button"
            onClick={onCreateAnother}
            className="cursor-pointer text-xs text-[#d6c9bc] underline-offset-4 hover:text-[#fbf9f5] hover:underline"
          >
            Create another
          </button>
          <button
            type="button"
            onClick={onEnterMuseum}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#6b1d39] px-5 py-2.5 text-xs font-semibold text-[#fbf9f5] hover:bg-[#822647] transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Enter My Museum
          </button>
        </div>
      </div>
    </div>
  );
};
