import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Music,
  Pause,
  Play,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createMuseumOnServer,
  buildShareUrl,
  formatRemainingTime,
  SavedMuseumLink,
  saveCreatedLink,
} from '../lib/api';
import { compressImageFile } from '../lib/imageUtils';
import { generateSampleArtwork } from '../lib/sampleArt';
import {
  AvatarAppearance,
  DEFAULT_AVATARS,
  DEFAULT_LETTER,
  DEFAULT_OPENING_LINES,
  DEFAULT_PHOTO_PROMPTS,
  LoveLetterContent,
  MemoryPhoto,
  MuseumData,
  MusicMood,
} from '../types/museum';

type StudioTab = 'photos' | 'story' | 'letter' | 'style';

interface CreatorStudioModalProps {
  initialLinks: SavedMuseumLink[];
  onClose: () => void;
  onCreated: (museum: MuseumData, shareUrl: string, expiresAt: string) => void;
  onOpenExisting: (id: string) => void;
}

function buildInitialPhotos(): MemoryPhoto[] {
  return DEFAULT_PHOTO_PROMPTS.map((item, idx) => ({
    id: `slot-${idx + 1}`,
    imageUrl: '',
    title: item.title,
    wish: item.wish,
    dateLabel: item.dateLabel,
  }));
}

export const CreatorStudioModal: React.FC<CreatorStudioModalProps> = ({
  initialLinks,
  onClose,
  onCreated,
  onOpenExisting,
}) => {
  const [tab, setTab] = useState<StudioTab>('photos');
  const [title, setTitle] = useState('The Museum of Us');
  const [fromName, setFromName] = useState('');
  const [toName, setToName] = useState('');
  const [subtitle, setSubtitle] = useState('Ten moments I never want to forget');
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [openingLines, setOpeningLines] = useState<[string, string, string]>([
    ...DEFAULT_OPENING_LINES,
  ] as [string, string, string]);
  const [finaleQuestion, setFinaleQuestion] = useState('Do you love me?');
  const [finaleSuccessTitle, setFinaleSuccessTitle] = useState('I love you more! ♡');
  const [finaleSuccessSubtitle, setFinaleSuccessSubtitle] = useState(
    'Every little moment, every lifetime.',
  );
  const [musicMood, setMusicMood] = useState<MusicMood>('musicbox');
  const [customAudioDataUrl, setCustomAudioDataUrl] = useState<string | null>(null);
  const [customAudioName, setCustomAudioName] = useState<string>('');
  const [audioPreviewPlaying, setAudioPreviewPlaying] = useState<boolean>(false);
  const [audioLoading, setAudioLoading] = useState<boolean>(false);
  const [avatars, setAvatars] = useState<AvatarAppearance>({ ...DEFAULT_AVATARS });
  const [letter, setLetter] = useState<LoveLetterContent>({ ...DEFAULT_LETTER });
  const [photos, setPhotos] = useState<MemoryPhoto[]>(buildInitialPhotos);

  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedLinks, setSavedLinks] = useState<SavedMuseumLink[]>(initialLinks);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setAudioPreviewPlaying(false);
  };

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
        previewAudioRef.current = null;
      }
    };
  }, []);

  const handleAudioFile = (file: File | null) => {
    if (!file) return;
    setError(null);
    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError('Audio file is too large. Please upload a track under 10 MB.');
      if (audioInputRef.current) audioInputRef.current.value = '';
      return;
    }
    const okMime = /^audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|m4a|aac|webm)$/i.test(file.type);
    const okExt = /\.(mp3|m4a|wav|ogg|aac|webm)$/i.test(file.name);
    if (!okMime && !okExt) {
      setError('Unsupported audio format. Please upload an MP3, M4A, WAV, OGG, AAC, or WebM file.');
      if (audioInputRef.current) audioInputRef.current.value = '';
      return;
    }

    stopPreviewAudio();
    setAudioLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:audio/')) {
        setCustomAudioDataUrl(result);
        setCustomAudioName(file.name);
      } else {
        setError('Could not read that audio file. Please try another MP3, M4A, or WAV file.');
      }
      setAudioLoading(false);
      if (audioInputRef.current) audioInputRef.current.value = '';
    };
    reader.onerror = () => {
      setError('Failed to read the selected audio file.');
      setAudioLoading(false);
      if (audioInputRef.current) audioInputRef.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  const toggleAudioPreview = () => {
    if (!customAudioDataUrl) return;
    if (audioPreviewPlaying) {
      previewAudioRef.current?.pause();
      setAudioPreviewPlaying(false);
      return;
    }
    if (!previewAudioRef.current || previewAudioRef.current.src !== customAudioDataUrl) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      const audio = new Audio(customAudioDataUrl);
      audio.volume = 0.65;
      audio.onended = () => setAudioPreviewPlaying(false);
      previewAudioRef.current = audio;
    }
    void previewAudioRef.current
      .play()
      .then(() => setAudioPreviewPlaying(true))
      .catch(() => {
        setAudioPreviewPlaying(false);
        setError('Could not play audio preview in this browser.');
      });
  };

  const handleRemoveCustomAudio = () => {
    stopPreviewAudio();
    if (previewAudioRef.current) {
      previewAudioRef.current.src = '';
      previewAudioRef.current = null;
    }
    setCustomAudioDataUrl(null);
    setCustomAudioName('');
    if (audioInputRef.current) audioInputRef.current.value = '';
  };

  const filledCount = photos.filter((p) => Boolean(p.imageUrl)).length;

  const handleBulkFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const files = Array.from(fileList).slice(0, 10);
    try {
      setUploadingSlot(-1);
      const next = [...photos];
      let targetIdx = next.findIndex((p) => !p.imageUrl);
      if (targetIdx === -1) targetIdx = 0;

      for (const file of files) {
        if (targetIdx >= 10) break;
        const compressed = await compressImageFile(file);
        next[targetIdx] = { ...next[targetIdx], imageUrl: compressed };
        const nextEmpty = next.findIndex((p, i) => i > targetIdx && !p.imageUrl);
        targetIdx = nextEmpty !== -1 ? nextEmpty : targetIdx + 1;
      }
      setPhotos(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process selected images.');
    } finally {
      setUploadingSlot(null);
      if (bulkInputRef.current) bulkInputRef.current.value = '';
    }
  };

  const handleSingleFile = async (slotIdx: number, file: File | null) => {
    if (!file) return;
    setError(null);
    try {
      setUploadingSlot(slotIdx);
      const compressed = await compressImageFile(file);
      setPhotos((prev) =>
        prev.map((item, i) => (i === slotIdx ? { ...item, imageUrl: compressed } : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const fillEmptyWithSampleArt = () => {
    setError(null);
    setPhotos((prev) =>
      prev.map((item, idx) =>
        item.imageUrl ? item : { ...item, imageUrl: generateSampleArtwork(idx) },
      ),
    );
  };

  const movePhoto = (idx: number, direction: -1 | 1) => {
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= photos.length) return;
    setPhotos((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[swapIdx];
      next[swapIdx] = temp;
      return next;
    });
  };

  const copySavedLink = async (link: SavedMuseumLink) => {
    try {
      await navigator.clipboard.writeText(link.shareUrl);
      setCopiedId(link.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === link.id ? null : curr)), 2000);
    } catch {
      setError('Could not copy automatically. Please copy the link manually.');
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (filledCount === 0) {
      setError('Please upload at least 1 photo (or fill with sample art) before creating your museum.');
      setTab('photos');
      return;
    }

    // Include filled photos; if user uploaded fewer than 10, fill empty slots cleanly with art so all 10 frames shine
    const finalPhotos = photos.map((p, idx) => ({
      ...p,
      id: `photo-${idx + 1}`,
      imageUrl: p.imageUrl || generateSampleArtwork(idx),
      title: p.title.trim() || `Memory ${idx + 1}`,
      wish: p.wish.trim() || 'Every moment with you is my favorite.',
      dateLabel: p.dateLabel?.trim() || `Chapter ${String(idx + 1).padStart(2, '0')}`,
    }));

    const payload = {
      title: title.trim() || 'The Museum of Us',
      fromName: fromName.trim() || 'Me',
      toName: toName.trim() || 'You',
      subtitle: subtitle.trim() || 'Ten moments I never want to forget',
      anniversaryDate: anniversaryDate.trim() || 'Forever & Always',
      openingLines,
      finaleQuestion: finaleQuestion.trim() || 'Do you love me?',
      finaleSuccessTitle: finaleSuccessTitle.trim() || 'I love you more! ♡',
      finaleSuccessSubtitle:
        finaleSuccessSubtitle.trim() || 'Every little moment, every lifetime.',
      musicMood,
      ...(customAudioDataUrl
        ? {
            customAudioDataUrl,
            customAudioName: customAudioName || 'Uploaded Song',
          }
        : {}),
      avatars,
      letter,
      photos: finalPhotos,
    };

    stopPreviewAudio();
    setSubmitting(true);
    try {
      const res = await createMuseumOnServer(payload);
      const shareUrl = buildShareUrl(res.id);
      const entry: SavedMuseumLink = {
        id: res.id,
        title: payload.title,
        fromName: payload.fromName,
        toName: payload.toName,
        createdAt: res.createdAt,
        expiresAt: res.expiresAt,
        shareUrl,
      };
      saveCreatedLink(entry);
      setSavedLinks((prev) => [entry, ...prev.filter((i) => i.id !== entry.id)].slice(0, 12));

      const createdMuseum: MuseumData = {
        ...payload,
        id: res.id,
        createdAt: res.createdAt,
        expiresAt: res.expiresAt,
      };
      onCreated(createdMuseum, shareUrl, res.expiresAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong saving your museum.');
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: Array<{ id: StudioTab; label: string }> = [
    { id: 'photos', label: `01. Photos (${filledCount}/10)` },
    { id: 'story', label: '02. Story & Finale' },
    { id: 'letter', label: '03. Love Letter' },
    { id: 'style', label: '04. Couple & Music' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#12060b]/88 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Create your 3D museum"
    >
      <div className="flex h-[100dvh] sm:h-auto sm:max-h-[92vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-none sm:rounded-md border-0 sm:border border-[#c5a059]/30 bg-[#1e0d14] text-[#f7f3eb] shadow-[0_30px_100px_rgba(0,0,0,0.7)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#f7f3eb]/12 px-4 sm:px-6 pt-safe pb-3 sm:py-4">
          <div className="min-w-0 pt-2 sm:pt-0">
            <h2 className="font-editorial text-xl sm:text-3xl font-medium tracking-tight text-[#fbf9f5]">
              Create Your Museum
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#d6c9bc]">
              Add up to 10 photos, custom music &amp; wishes · Links stay live for 7 days
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopPreviewAudio();
              onClose();
            }}
            aria-label="Close creator"
            className="mt-2 sm:mt-0 flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-[#d6c9bc] hover:bg-[#f7f3eb]/10 hover:text-white transition-colors shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto border-b border-[#f7f3eb]/10 bg-[#17090f] px-4 sm:px-6 py-2.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#6b1d39] text-[#fbf9f5]'
                  : 'text-[#d6c9bc] hover:bg-[#f7f3eb]/8 hover:text-[#fbf9f5]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto museum-scroll px-4 sm:px-6 py-5 sm:py-6">
          {error && (
            <div className="mb-5 rounded-md border border-[#df6f6f]/45 bg-[#4a1420] px-4 py-3 text-sm text-[#ffd6d6]">
              {error}
            </div>
          )}

          {tab === 'photos' && (
            <div className="space-y-6">
              {/* Bulk upload strip */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f7f3eb]/12 pb-5">
                <div>
                  <div className="text-sm font-medium text-[#fbf9f5]">
                    Upload your 10 gallery memories
                  </div>
                  <div className="mt-0.5 text-xs text-[#cbbcaf]">
                    Select multiple photos at once or fill individual frames below. Empty frames use keepsake artwork.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={bulkInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleBulkFiles(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => bulkInputRef.current?.click()}
                    disabled={uploadingSlot !== null}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#c5a059] px-4 py-2 text-xs font-semibold text-[#1e0d14] hover:bg-[#d6b676] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {uploadingSlot === -1 ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload Multiple Photos
                  </button>
                  <button
                    type="button"
                    onClick={fillEmptyWithSampleArt}
                    className="cursor-pointer rounded-md border border-[#f7f3eb]/20 px-4 py-2 text-xs font-medium text-[#f7f3eb] hover:bg-[#f7f3eb]/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Fill Empty Slots with Art
                  </button>
                </div>
              </div>

              {/* 10 Photo Slots */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="flex gap-3.5 rounded-md border border-[#f7f3eb]/12 bg-[#26121b] p-3.5"
                  >
                    {/* Thumbnail / upload target */}
                    <label className="relative flex h-28 w-24 shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-sm border border-[#c5a059]/35 bg-[#17090f] text-center hover:border-[#e5cea0] transition-colors">
                      {photo.imageUrl ? (
                        <img
                          src={photo.imageUrl}
                          alt={photo.title || `Frame ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 px-1 text-[#cbbcaf]">
                          {uploadingSlot === idx ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#c5a059]" />
                          ) : (
                            <ImagePlus className="h-5 w-5 text-[#c5a059]" />
                          )}
                          <span className="text-[11px] tabular-nums">Frame {idx + 1}</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleSingleFile(idx, e.target.files?.[0] || null)}
                      />
                    </label>

                    {/* Title, wish, actions */}
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#d6b676] tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {idx % 2 === 0 ? 'Left Wall' : 'Right Wall'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move earlier"
                            className="cursor-pointer rounded p-1 text-[#cbbcaf] hover:bg-[#f7f3eb]/10 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, 1)}
                            disabled={idx === photos.length - 1}
                            aria-label="Move later"
                            className="cursor-pointer rounded p-1 text-[#cbbcaf] hover:bg-[#f7f3eb]/10 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          {photo.imageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotos((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, imageUrl: '' } : p)),
                                )
                              }
                              aria-label="Remove photo"
                              className="cursor-pointer rounded p-1 text-[#e89ea8] hover:bg-[#df6f6f]/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={photo.title}
                        maxLength={80}
                        onChange={(e) =>
                          setPhotos((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, title: e.target.value } : p)),
                          )
                        }
                        placeholder="Photo title (e.g. Partners in Chaos)"
                        className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-2.5 py-1.5 text-sm text-[#fbf9f5] placeholder:text-[#8b7a75] focus:border-[#c5a059] focus:outline-none"
                      />
                      <textarea
                        value={photo.wish}
                        maxLength={260}
                        rows={2}
                        onChange={(e) =>
                          setPhotos((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, wish: e.target.value } : p)),
                          )
                        }
                        placeholder="Your wish or memory caption..."
                        className="w-full resize-none rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-2.5 py-1.5 text-xs leading-relaxed text-[#eee5dc] placeholder:text-[#8b7a75] focus:border-[#c5a059] focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'story' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <h3 className="font-editorial text-xl text-[#fbf9f5]">Museum Plaque</h3>
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Museum Title</span>
                  <input
                    type="text"
                    value={title}
                    maxLength={80}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#d6c9bc]">Your Name (From)</span>
                    <input
                      type="text"
                      value={fromName}
                      maxLength={50}
                      placeholder="e.g. Liam"
                      onChange={(e) => setFromName(e.target.value)}
                      className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] placeholder:text-[#8b7a75] focus:border-[#c5a059] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#d6c9bc]">Favorite Person (To)</span>
                    <input
                      type="text"
                      value={toName}
                      maxLength={50}
                      placeholder="e.g. Maya"
                      onChange={(e) => setToName(e.target.value)}
                      className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] placeholder:text-[#8b7a75] focus:border-[#c5a059] focus:outline-none"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Subtitle</span>
                  <input
                    type="text"
                    value={subtitle}
                    maxLength={120}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Special Date (Optional)</span>
                  <input
                    type="text"
                    value={anniversaryDate}
                    maxLength={60}
                    placeholder="e.g. Since October 2024"
                    onChange={(e) => setAnniversaryDate(e.target.value)}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] placeholder:text-[#8b7a75] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
              </div>

              <div className="space-y-4">
                <h3 className="font-editorial text-xl text-[#fbf9f5]">Opening Rose Scene & Finale</h3>
                {openingLines.map((line, idx) => (
                  <label key={idx} className="block space-y-1">
                    <span className="text-xs text-[#d6c9bc]">Opening Line {idx + 1}</span>
                    <input
                      type="text"
                      value={line}
                      maxLength={100}
                      onChange={(e) => {
                        const copy = [...openingLines] as [string, string, string];
                        copy[idx] = e.target.value;
                        setOpeningLines(copy);
                      }}
                      className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                    />
                  </label>
                ))}
                <label className="block space-y-1 pt-2">
                  <span className="text-xs text-[#d6c9bc]">Finale Wall Question</span>
                  <input
                    type="text"
                    value={finaleQuestion}
                    maxLength={100}
                    onChange={(e) => setFinaleQuestion(e.target.value)}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#d6c9bc]">YES Celebration Title</span>
                    <input
                      type="text"
                      value={finaleSuccessTitle}
                      maxLength={80}
                      onChange={(e) => setFinaleSuccessTitle(e.target.value)}
                      className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#d6c9bc]">YES Subtitle</span>
                    <input
                      type="text"
                      value={finaleSuccessSubtitle}
                      maxLength={140}
                      onChange={(e) => setFinaleSuccessSubtitle(e.target.value)}
                      className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {tab === 'letter' && (
            <div className="mx-auto max-w-[680px] space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Letter Kicker</span>
                  <input
                    type="text"
                    value={letter.kicker}
                    maxLength={80}
                    onChange={(e) => setLetter((prev) => ({ ...prev, kicker: e.target.value }))}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Salutation</span>
                  <input
                    type="text"
                    value={letter.salutation}
                    maxLength={80}
                    onChange={(e) => setLetter((prev) => ({ ...prev, salutation: e.target.value }))}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs text-[#d6c9bc]">Letter Heading</span>
                <input
                  type="text"
                  value={letter.heading}
                  maxLength={100}
                  onChange={(e) => setLetter((prev) => ({ ...prev, heading: e.target.value }))}
                  className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 font-editorial text-lg text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#d6c9bc]">Your Love Letter & Wishes</span>
                <textarea
                  value={letter.body}
                  maxLength={3200}
                  rows={8}
                  onChange={(e) => setLetter((prev) => ({ ...prev, body: e.target.value }))}
                  className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3.5 py-2.5 text-sm leading-relaxed text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Closing Line</span>
                  <input
                    type="text"
                    value={letter.closing}
                    maxLength={80}
                    onChange={(e) => setLetter((prev) => ({ ...prev, closing: e.target.value }))}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-[#d6c9bc]">Signature</span>
                  <input
                    type="text"
                    value={letter.signature}
                    maxLength={80}
                    onChange={(e) => setLetter((prev) => ({ ...prev, signature: e.target.value }))}
                    className="w-full rounded-sm border border-[#f7f3eb]/15 bg-[#17090f] px-3 py-2 text-sm text-[#fbf9f5] focus:border-[#c5a059] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'style' && (
            <div className="space-y-8">
              <div className="space-y-5">
                <div>
                  <h3 className="font-editorial text-xl text-[#fbf9f5]">Background Soundtrack</h3>
                  <p className="mt-0.5 text-xs text-[#cbbcaf]">
                    Upload your favorite song to loop inside the museum, or pick a gentle built-in melody below.
                  </p>
                </div>

                {/* Custom Audio Upload */}
                <div className="rounded-md border border-[#c5a059]/35 bg-[#26121b] p-4">
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/aac,audio/webm,.mp3,.m4a,.wav,.ogg,.aac,.webm"
                    className="hidden"
                    onChange={(e) => handleAudioFile(e.target.files?.[0] || null)}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-[#c5a059]/35 bg-[#17090f] text-[#e5cea0]">
                        <Music className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#fbf9f5] truncate">
                          {customAudioDataUrl ? customAudioName || 'Custom Song Ready' : 'Upload Your Own Song'}
                        </div>
                        <div className="mt-0.5 text-xs text-[#cbbcaf]">
                          {customAudioDataUrl
                            ? 'Loops gently while walking through your museum'
                            : 'MP3, M4A, WAV, OGG, AAC or WebM · Max 10 MB'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {customAudioDataUrl && (
                        <>
                          <button
                            type="button"
                            onClick={toggleAudioPreview}
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-sm border border-[#c5a059]/45 px-3 py-1.5 text-xs font-medium text-[#e5cea0] hover:bg-[#c5a059]/15 transition-colors whitespace-nowrap shrink-0"
                          >
                            {audioPreviewPlaying ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                            {audioPreviewPlaying ? 'Pause' : 'Preview'}
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveCustomAudio}
                            aria-label="Remove uploaded song"
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-sm border border-[#df6f6f]/40 px-3 py-1.5 text-xs font-medium text-[#f2a8b1] hover:bg-[#df6f6f]/15 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        disabled={audioLoading}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-sm bg-[#c5a059] px-4 py-2 text-xs font-semibold text-[#1e0d14] hover:bg-[#d6b676] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {audioLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {customAudioDataUrl ? 'Replace Song' : 'Choose Audio File'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Built-in fallback melody moods */}
                <div>
                  <div className="text-xs text-[#cbbcaf] mb-2">
                    {customAudioDataUrl
                      ? 'Fallback melody (used only if a browser blocks audio playback):'
                      : 'Or choose a built-in melody:'}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {(
                      [
                        { id: 'musicbox', name: 'Music Box', desc: 'Delicate crystalline lullaby' },
                        { id: 'piano', name: 'Soft Piano Waltz', desc: 'Warm evening chords' },
                        { id: 'harp', name: 'Dreamy Harp', desc: 'Airy romantic arpeggios' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMusicMood(m.id)}
                        className={`min-h-[44px] cursor-pointer rounded-md border px-4 py-3 text-left transition-colors ${
                          musicMood === m.id
                            ? 'border-[#c5a059] bg-[#4a1829] text-[#fbf9f5]'
                            : 'border-[#f7f3eb]/12 bg-[#26121b] text-[#d6c9bc] hover:border-[#f7f3eb]/30'
                        }`}
                      >
                        <div className="text-sm font-medium">{m.name}</div>
                        <div className="mt-0.5 text-xs opacity-80">{m.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="rounded-md border border-[#f7f3eb]/12 bg-[#26121b] p-4 space-y-3">
                  <div className="text-sm font-medium text-[#fbf9f5]">Partner A (Gives the Roses)</div>
                  <div className="grid grid-cols-2 gap-3 text-xs text-[#d6c9bc]">
                    {(
                      [
                        ['partnerAHair', 'Hair Color'],
                        ['partnerASkin', 'Skin Tone'],
                        ['partnerAShirt', 'Shirt Color'],
                        ['partnerAPants', 'Trousers Color'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between gap-2 rounded-sm bg-[#17090f] px-3 py-2">
                        <span>{label}</span>
                        <input
                          type="color"
                          value={avatars[key]}
                          onChange={(e) => setAvatars((prev) => ({ ...prev, [key]: e.target.value }))}
                          className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-[#f7f3eb]/12 bg-[#26121b] p-4 space-y-3">
                  <div className="text-sm font-medium text-[#fbf9f5]">Partner B (Receives the Roses)</div>
                  <div className="grid grid-cols-2 gap-3 text-xs text-[#d6c9bc]">
                    {(
                      [
                        ['partnerBHair', 'Hair Color'],
                        ['partnerBSkin', 'Skin Tone'],
                        ['partnerBTop', 'Top Color'],
                        ['partnerBPants', 'Jeans Color'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between gap-2 rounded-sm bg-[#17090f] px-3 py-2">
                        <span>{label}</span>
                        <input
                          type="color"
                          value={avatars[key]}
                          onChange={(e) => setAvatars((prev) => ({ ...prev, [key]: e.target.value }))}
                          className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {savedLinks.length > 0 && (
                <div className="border-t border-[#f7f3eb]/12 pt-5">
                  <h3 className="font-editorial text-xl text-[#fbf9f5]">Your Created Links</h3>
                  <div className="mt-3 divide-y divide-[#f7f3eb]/10 rounded-md border border-[#f7f3eb]/12 bg-[#26121b]">
                    {savedLinks.map((item) => {
                      const status = formatRemainingTime(item.expiresAt);
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#fbf9f5] truncate">
                              {item.title} · {item.fromName} → {item.toName}
                            </div>
                            <div className="mt-0.5 text-[#cbbcaf] tabular-nums">
                              {status.label}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void copySavedLink(item)}
                              disabled={status.expired}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#c5a059]/45 px-3 py-1.5 text-[#e5cea0] hover:bg-[#c5a059]/15 disabled:opacity-40 whitespace-nowrap"
                            >
                              {copiedId === item.id ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copiedId === item.id ? 'Copied' : 'Copy Link'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenExisting(item.id)}
                              disabled={status.expired}
                              className="cursor-pointer rounded-sm bg-[#6b1d39] px-3 py-1.5 text-[#fbf9f5] hover:bg-[#822647] disabled:opacity-40 whitespace-nowrap"
                            >
                              Open
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[#f7f3eb]/12 bg-[#17090f] px-4 sm:px-6 pt-3 pb-safe">
          <div className="text-xs text-[#cbbcaf] tabular-nums pb-0 sm:pb-3">
            {filledCount}/10 photos{customAudioDataUrl ? ' · Custom song attached' : ''} · Expires in 7 days
          </div>
          <div className="flex items-center justify-end gap-2.5 pb-3">
            <button
              type="button"
              onClick={() => {
                stopPreviewAudio();
                onClose();
              }}
              className="min-h-[44px] cursor-pointer rounded-md border border-[#f7f3eb]/18 px-4 py-2 text-xs font-medium text-[#e8decb] hover:bg-[#f7f3eb]/8 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none cursor-pointer items-center justify-center gap-2 rounded-md bg-[#c5a059] px-5 py-2.5 text-xs font-semibold text-[#1e0d14] hover:bg-[#d6b676] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? 'Creating Link...' : 'Create & Get Share Link'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
