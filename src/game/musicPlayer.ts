import {
  DEFAULT_MUSIC_SETTINGS,
  getNextTrackIndex,
  getPianoPreset,
  midiToFreq,
  sanitizeMusicSettings,
  type CustomTrackMeta,
  type MusicSettings,
} from './musicLogic';
import { getCustomTrackBlob, updateCustomTrackDuration } from './musicStore';

export interface MusicPlaybackSnapshot {
  isPlaying: boolean;
  waitingForGesture: boolean;
  currentTimeSec: number;
  durationSec: number;
  activeTrackId: string | null;
  activeTitle: string;
}

interface MusicPlayerCallbacks {
  onPlaybackChange: (snap: MusicPlaybackSnapshot) => void;
  onActiveTrackChange: (trackId: string | null) => void;
  onTrackDurationDetected: (trackId: string, durationSec: number) => void;
}

/**
 * Dual-mode background music engine:
 * 1) Procedural Soft Felt Piano Synthesizer (Web Audio API, zero external assets, gentle low-pass + echo)
 * 2) Custom User MP3 Playlist Player (HTMLAudioElement backed by local IndexedDB blobs)
 */
export class BackgroundMusicEngine {
  private callbacks: MusicPlayerCallbacks;
  private settings: MusicSettings = { ...DEFAULT_MUSIC_SETTINGS };
  private tracks: CustomTrackMeta[] = [];
  private globalMuted = false;

  // Web Audio Soft Piano state
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pianoFilter: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private pianoTimer: number | null = null;
  private pianoStep = 0;
  private nextNoteTime = 0;
  private pianoPlaying = false;

  // HTMLAudioElement Custom MP3 state
  private audioEl: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private loadedTrackId: string | null = null;
  private customPlaying = false;
  private waitingForGesture = false;
  private unlocked = false;
  private loadNonce = 0;

  constructor(callbacks: MusicPlayerCallbacks) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined') {
      const el = new Audio();
      el.preload = 'auto';
      el.addEventListener('ended', () => {
        this.handleCustomEnded();
      });
      el.addEventListener('loadedmetadata', () => {
        if (this.loadedTrackId && Number.isFinite(el.duration) && el.duration > 0) {
          const dur = Math.round(el.duration);
          void updateCustomTrackDuration(this.loadedTrackId, dur);
          this.callbacks.onTrackDurationDetected(this.loadedTrackId, dur);
        }
        this.emitSnapshot();
      });
      el.addEventListener('timeupdate', () => {
        this.emitSnapshot();
      });
      el.addEventListener('play', () => {
        this.customPlaying = true;
        this.waitingForGesture = false;
        this.emitSnapshot();
      });
      el.addEventListener('pause', () => {
        this.customPlaying = false;
        this.emitSnapshot();
      });
      this.audioEl = el;
    }
  }

  public setTracks(tracks: CustomTrackMeta[]): void {
    this.tracks = tracks;
    if (
      this.settings.source === 'custom' &&
      this.settings.activeTrackId &&
      !tracks.some((t) => t.id === this.settings.activeTrackId)
    ) {
      this.settings.activeTrackId = tracks[0]?.id ?? null;
      this.callbacks.onActiveTrackChange(this.settings.activeTrackId);
    }
    this.syncPlayback();
  }

  public setSettings(next: MusicSettings): void {
    const prevPreset = this.settings.pianoPresetId;
    const prevSource = this.settings.source;
    const prevTrack = this.settings.activeTrackId;
    this.settings = sanitizeMusicSettings(next);

    if (prevPreset !== this.settings.pianoPresetId) {
      this.pianoStep = 0;
    }
    this.applyVolume();

    if (prevSource !== this.settings.source || prevTrack !== this.settings.activeTrackId) {
      this.syncPlayback();
    } else {
      this.syncPlayback();
    }
  }

  public setGlobalMuted(muted: boolean): void {
    this.globalMuted = muted;
    this.applyVolume();
    this.syncPlayback();
  }

  public unlockFromGesture(): void {
    this.unlocked = true;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (this.settings.enabled && !this.globalMuted) {
      this.syncPlayback();
    }
  }

  public playCustomTrack(trackId: string): void {
    this.unlocked = true;
    this.settings = {
      ...this.settings,
      enabled: true,
      source: 'custom',
      activeTrackId: trackId,
    };
    this.callbacks.onActiveTrackChange(trackId);
    this.syncPlayback();
  }

  public stepTrack(direction: 'next' | 'prev'): void {
    if (this.settings.source !== 'custom' || this.tracks.length === 0) return;
    const currIdx = this.tracks.findIndex((t) => t.id === this.settings.activeTrackId);
    const nextIdx = getNextTrackIndex(
      currIdx,
      this.tracks.length,
      direction,
      'all',
      this.settings.shuffle
    );
    const nextTrack = this.tracks[nextIdx];
    if (nextTrack) {
      this.playCustomTrack(nextTrack.id);
    }
  }

  public seekCustom(seconds: number): void {
    if (!this.audioEl || this.settings.source !== 'custom') return;
    if (Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
      this.audioEl.currentTime = Math.max(0, Math.min(this.audioEl.duration, seconds));
      this.emitSnapshot();
    }
  }

  public getSnapshot(): MusicPlaybackSnapshot {
    const preset = getPianoPreset(this.settings.pianoPresetId);
    const activeTrack =
      this.settings.source === 'custom'
        ? this.tracks.find((t) => t.id === this.settings.activeTrackId) ?? this.tracks[0] ?? null
        : null;
    const isPlaying =
      !this.globalMuted &&
      this.settings.enabled &&
      (this.settings.source === 'custom' && activeTrack ? this.customPlaying : this.pianoPlaying);

    return {
      isPlaying,
      waitingForGesture: this.waitingForGesture,
      currentTimeSec:
        this.settings.source === 'custom' && this.audioEl && Number.isFinite(this.audioEl.currentTime)
          ? this.audioEl.currentTime
          : 0,
      durationSec:
        this.settings.source === 'custom' && this.audioEl && Number.isFinite(this.audioEl.duration)
          ? this.audioEl.duration
          : activeTrack?.durationSec ?? 0,
      activeTrackId: activeTrack?.id ?? null,
      activeTitle:
        this.settings.source === 'custom' && activeTrack
          ? activeTrack.name
          : `Soft Piano · ${preset.name}`,
    };
  }

  private emitSnapshot(): void {
    this.callbacks.onPlaybackChange(this.getSnapshot());
  }

  private applyVolume(): void {
    const vol = this.globalMuted || !this.settings.enabled ? 0 : this.settings.volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(vol * 0.48, this.ctx.currentTime, 0.08);
    }
    if (this.audioEl) {
      this.audioEl.volume = Math.max(0, Math.min(1, vol));
    }
  }

  private syncPlayback(): void {
    const shouldPlay = this.settings.enabled && !this.globalMuted;
    if (!shouldPlay) {
      this.stopPiano();
      this.pauseCustom();
      this.waitingForGesture = false;
      this.emitSnapshot();
      return;
    }

    const useCustom = this.settings.source === 'custom' && this.tracks.length > 0;
    if (useCustom) {
      this.stopPiano();
      const targetId =
        this.tracks.find((t) => t.id === this.settings.activeTrackId)?.id ?? this.tracks[0].id;
      if (targetId !== this.settings.activeTrackId) {
        this.settings.activeTrackId = targetId;
        this.callbacks.onActiveTrackChange(targetId);
      }
      void this.startCustomTrack(targetId);
    } else {
      this.pauseCustom();
      this.startPiano();
    }
  }

  private ensurePianoGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.settings.volume * 0.48, ctx.currentTime);

      // Soft felt-hammer low-pass filter removes digital harshness
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1780, ctx.currentTime);
      filter.Q.setValueAtTime(0.65, ctx.currentTime);

      // Gentle ambient cavern reverb via short damped echo loop
      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.36, ctx.currentTime);
      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.28, ctx.currentTime);
      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.34, ctx.currentTime);
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.setValueAtTime(1250, ctx.currentTime);

      filter.connect(master);
      filter.connect(delay);
      delay.connect(wetFilter);
      wetFilter.connect(feedback);
      feedback.connect(delay);
      wetFilter.connect(wetGain);
      wetGain.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.pianoFilter = filter;
      this.delayNode = delay;
      this.delayFeedback = feedback;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private startPiano(): void {
    const ctx = this.ensurePianoGraph();
    if (!ctx) return;

    if (ctx.state === 'suspended' && !this.unlocked) {
      this.waitingForGesture = true;
      this.pianoPlaying = false;
      this.emitSnapshot();
      return;
    }

    this.waitingForGesture = false;
    this.applyVolume();

    if (this.pianoTimer !== null) {
      this.pianoPlaying = true;
      this.emitSnapshot();
      return;
    }

    this.nextNoteTime = ctx.currentTime + 0.08;
    this.pianoPlaying = true;
    this.schedulePianoNotes();
    this.pianoTimer = window.setInterval(() => {
      this.schedulePianoNotes();
    }, 240);
    this.emitSnapshot();
  }

  private stopPiano(): void {
    if (this.pianoTimer !== null) {
      window.clearInterval(this.pianoTimer);
      this.pianoTimer = null;
    }
    this.pianoPlaying = false;
  }

  private schedulePianoNotes(): void {
    if (!this.ctx || !this.pianoFilter || !this.pianoPlaying) return;
    if (this.ctx.state === 'suspended') {
      if (this.unlocked) {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    const preset = getPianoPreset(this.settings.pianoPresetId);
    const eighthSec = 60 / preset.bpm / 2;
    const lookaheadEnd = this.ctx.currentTime + 0.65;

    while (this.nextNoteTime < lookaheadEnd) {
      const chordIdx = Math.floor(this.pianoStep / 8) % preset.chords.length;
      const beatInBar = this.pianoStep % 8;
      const chord = preset.chords[chordIdx];

      // Trigger warm sustained left-hand bass pad on beat 0 (and light octave support on beat 4)
      if (beatInBar === 0) {
        chord.bass.forEach((midi, idx) => {
          this.triggerFeltPianoNote(
            midi,
            this.nextNoteTime + idx * 0.035,
            0.16,
            eighthSec * 7.6
          );
        });
      } else if (beatInBar === 4 && chord.bass.length > 1) {
        this.triggerFeltPianoNote(chord.bass[1], this.nextNoteTime, 0.09, eighthSec * 4.2);
      }

      // Trigger gentle right-hand felt melody note with subtle human timing & velocity breathing
      const melodyMidi = chord.notes[beatInBar % chord.notes.length];
      const velocity = beatInBar === 0 || beatInBar === 3 ? 0.145 : beatInBar === 6 ? 0.085 : 0.11;
      const humanDelay = ((this.pianoStep * 17) % 7) * 0.004;
      this.triggerFeltPianoNote(
        melodyMidi,
        this.nextNoteTime + humanDelay,
        velocity,
        eighthSec * (beatInBar === 3 ? 4.4 : 3.1)
      );

      this.nextNoteTime += eighthSec;
      this.pianoStep += 1;
    }
  }

  private triggerFeltPianoNote(
    midi: number,
    startTime: number,
    velocity: number,
    durationSec: number
  ): void {
    if (!this.ctx || !this.pianoFilter) return;
    const freq = midiToFreq(midi);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    // Soft felt hammer attack
    env.gain.linearRampToValueAtTime(velocity, startTime + 0.018);
    // Smooth acoustic decay & warm sustain tail
    env.gain.exponentialRampToValueAtTime(velocity * 0.34, startTime + Math.min(0.45, durationSec * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    // Layer 1: Pure warm fundamental sine
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    // Layer 2: Soft woody triangle harmonic slightly detuned (+1.8 cents)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    osc2.detune.setValueAtTime(1.8, startTime);
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.18, startTime);

    // Layer 3: Whisper-quiet upper resonance for real piano body
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, startTime);
    const osc3Gain = this.ctx.createGain();
    osc3Gain.gain.setValueAtTime(0.045, startTime);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    osc3.connect(osc3Gain);
    osc3Gain.connect(env);
    env.connect(this.pianoFilter);

    const stopTime = startTime + durationSec + 0.06;
    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(stopTime);
    osc2.stop(stopTime);
    osc3.stop(stopTime);
  }

  private async startCustomTrack(trackId: string): Promise<void> {
    if (!this.audioEl) return;
    const nonce = ++this.loadNonce;

    if (this.loadedTrackId !== trackId) {
      const blob = await getCustomTrackBlob(trackId);
      if (nonce !== this.loadNonce) return;
      if (!blob) {
        this.loadedTrackId = null;
        this.emitSnapshot();
        return;
      }
      if (this.currentObjectUrl) {
        URL.revokeObjectURL(this.currentObjectUrl);
        this.currentObjectUrl = null;
      }
      const url = URL.createObjectURL(blob);
      this.currentObjectUrl = url;
      this.loadedTrackId = trackId;
      this.audioEl.src = url;
      this.audioEl.currentTime = 0;
    }

    this.applyVolume();
    try {
      await this.audioEl.play();
      this.waitingForGesture = false;
      this.customPlaying = true;
    } catch {
      this.waitingForGesture = true;
      this.customPlaying = false;
    }
    this.emitSnapshot();
  }

  private pauseCustom(): void {
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.customPlaying = false;
  }

  private handleCustomEnded(): void {
    if (!this.settings.enabled || this.globalMuted || this.settings.source !== 'custom') return;
    if (this.tracks.length === 0) return;
    if (this.settings.loopMode === 'one' && this.audioEl) {
      this.audioEl.currentTime = 0;
      void this.audioEl.play().catch(() => {});
      return;
    }
    const currIdx = this.tracks.findIndex((t) => t.id === this.settings.activeTrackId);
    const nextIdx = getNextTrackIndex(
      currIdx,
      this.tracks.length,
      'next',
      this.settings.loopMode,
      this.settings.shuffle
    );
    const nextTrack = this.tracks[nextIdx];
    if (nextTrack) {
      this.playCustomTrack(nextTrack.id);
    }
  }

  public destroy(): void {
    this.stopPiano();
    this.pauseCustom();
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    if (this.delayNode) {
      this.delayNode.disconnect();
      this.delayNode = null;
    }
    if (this.delayFeedback) {
      this.delayFeedback.disconnect();
      this.delayFeedback = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
