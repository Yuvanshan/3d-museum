import { MusicMood } from '../types/museum';

/**
 * Dual-mode romantic soundtrack engine:
 * 1. Plays the user's uploaded custom audio file seamlessly in a loop when present.
 * 2. Otherwise falls back to a gentle procedural Web Audio synthesizer (zero 404s).
 */
class RomanticMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private playing = false;
  private mood: MusicMood = 'musicbox';

  private audioEl: HTMLAudioElement | null = null;
  private customAudioUrl: string | null = null;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.16;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMood(mood: MusicMood) {
    this.mood = mood;
  }

  public setCustomAudio(dataUrl?: string | null) {
    const nextUrl = dataUrl && dataUrl.trim() ? dataUrl.trim() : null;
    if (nextUrl === this.customAudioUrl) return;
    this.customAudioUrl = nextUrl;

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
    }

    if (this.customAudioUrl) {
      const el = new Audio(this.customAudioUrl);
      el.loop = true;
      el.volume = 0.55;
      el.preload = 'auto';
      this.audioEl = el;
      if (this.playing) {
        this.stopSynth();
        void this.audioEl.play().catch(() => {
          // Fallback to synth if audio playback fails
          this.startSynth();
        });
      }
    } else if (this.playing) {
      this.startSynth();
    }
  }

  public start(mood?: MusicMood, customAudioDataUrl?: string | null) {
    if (mood) this.mood = mood;
    if (customAudioDataUrl !== undefined) {
      this.setCustomAudio(customAudioDataUrl);
    }

    if (this.playing) return;
    this.playing = true;

    if (this.customAudioUrl && this.audioEl) {
      this.stopSynth();
      this.audioEl.currentTime = this.audioEl.currentTime || 0;
      void this.audioEl.play().catch(() => {
        this.startSynth();
      });
      return;
    }

    this.startSynth();
  }

  private startSynth() {
    try {
      this.ensureContext();
    } catch {
      return;
    }
    if (this.timer !== null) return;
    this.step = 0;

    const bpm = this.mood === 'piano' ? 76 : this.mood === 'harp' ? 88 : 96;
    const intervalMs = Math.round((60 / bpm) * 500);

    const scheduleNote = () => {
      if (!this.playing || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;

      // Warm romantic progression in F major: F - Dm - Bb - C
      const patterns: Record<MusicMood, number[][]> = {
        musicbox: [
          [523.25, 659.25, 783.99, 659.25],
          [587.33, 698.46, 880.0, 698.46],
          [466.16, 587.33, 698.46, 587.33],
          [523.25, 659.25, 783.99, 1046.5],
        ],
        piano: [
          [349.23, 440.0, 523.25, 698.46],
          [293.66, 349.23, 440.0, 587.33],
          [233.08, 349.23, 466.16, 587.33],
          [261.63, 392.0, 523.25, 659.25],
        ],
        harp: [
          [349.23, 440.0, 523.25, 659.25],
          [293.66, 440.0, 523.25, 698.46],
          [233.08, 349.23, 440.0, 587.33],
          [261.63, 329.63, 392.0, 523.25],
        ],
      };

      const bars = patterns[this.mood];
      const barIdx = Math.floor(this.step / 4) % bars.length;
      const noteIdx = this.step % 4;
      const freq = bars[barIdx][noteIdx];

      this.playTone(
        freq,
        now,
        this.mood === 'musicbox' ? 1.4 : 1.9,
        noteIdx === 0 ? 0.34 : 0.22,
      );

      if (noteIdx === 0) {
        this.playTone(freq * 0.5, now, 2.4, 0.2, 'sine');
      }

      if (noteIdx === 2 && barIdx % 2 === 1) {
        this.playTone(freq * 1.5, now + 0.08, 1.1, 0.1, 'sine');
      }

      this.step += 1;
    };

    scheduleNote();
    this.timer = window.setInterval(scheduleNote, intervalMs);
  }

  private stopSynth() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public stop() {
    this.playing = false;
    this.stopSynth();
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  public restart(mood?: MusicMood, customAudioDataUrl?: string | null) {
    if (mood) this.mood = mood;
    if (customAudioDataUrl !== undefined) {
      this.setCustomAudio(customAudioDataUrl);
    }
    this.step = 0;
    if (this.audioEl) {
      this.audioEl.currentTime = 0;
    }
    if (this.playing) {
      if (this.customAudioUrl && this.audioEl) {
        this.stopSynth();
        void this.audioEl.play().catch(() => {
          this.startSynth();
        });
      } else {
        this.stopSynth();
        this.startSynth();
      }
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public playChime(type: 'rose' | 'yes' | 'no' | 'letter') {
    try {
      this.ensureContext();
    } catch {
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (type === 'yes') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.playTone(f, now + i * 0.09, 1.3, 0.24, 'triangle');
      });
    } else if (type === 'no') {
      this.playTone(320, now, 0.18, 0.14, 'triangle');
      this.playTone(255, now + 0.08, 0.22, 0.14, 'triangle');
    } else if (type === 'letter') {
      this.playTone(440, now, 0.8, 0.16, 'sine');
      this.playTone(659.25, now + 0.14, 1.2, 0.18, 'sine');
    } else {
      this.playTone(587.33, now, 0.9, 0.14, 'sine');
      this.playTone(880, now + 0.1, 1.1, 0.12, 'sine');
    }
  }

  private playTone(
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    typeOverride?: OscillatorType,
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = typeOverride || (this.mood === 'piano' ? 'triangle' : 'sine');
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }
}

export const musicEngine = new RomanticMusicEngine();
