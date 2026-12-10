export type MusicSourceMode = 'piano' | 'custom';
export type MusicLoopMode = 'all' | 'one';

export interface PianoChordStep {
  /** Left-hand warm bass MIDI notes */
  bass: number[];
  /** Right-hand soft arpeggiated melody MIDI notes */
  notes: number[];
}

export interface PianoPresetDef {
  id: string;
  name: string;
  subtitle: string;
  bpm: number;
  chords: PianoChordStep[];
}

export interface CustomTrackMeta {
  id: string;
  name: string;
  fileName: string;
  sizeBytes: number;
  durationSec: number | null;
  addedAt: number;
  mimeType: string;
}

export interface MusicSettings {
  enabled: boolean;
  source: MusicSourceMode;
  pianoPresetId: string;
  volume: number; // 0..1
  loopMode: MusicLoopMode;
  shuffle: boolean;
  activeTrackId: string | null;
}

export const DEFAULT_MUSIC_SETTINGS: MusicSettings = {
  enabled: true,
  source: 'piano',
  pianoPresetId: 'lantern_nocturne',
  volume: 0.42,
  loopMode: 'all',
  shuffle: false,
  activeTrackId: null,
};

export const MAX_CUSTOM_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB per file

/**
 * Three handcrafted soft felt-piano compositions designed for gentle atmospheric background play.
 */
export const PIANO_PRESETS: PianoPresetDef[] = [
  {
    id: 'lantern_nocturne',
    name: 'Lantern Nocturne',
    subtitle: 'Warm D-minor felt piano arpeggios',
    bpm: 64,
    chords: [
      { bass: [50, 57], notes: [62, 65, 69, 74, 69, 65, 64, 69] }, // Dm9
      { bass: [46, 53], notes: [62, 65, 69, 70, 69, 65, 62, 65] }, // Bbmaj7
      { bass: [48, 55], notes: [60, 64, 67, 72, 74, 72, 67, 64] }, // Cadd9
      { bass: [45, 52], notes: [60, 64, 69, 72, 69, 67, 64, 62] }, // Am7
      { bass: [43, 50], notes: [58, 62, 65, 69, 67, 65, 62, 65] }, // Gm9
      { bass: [50, 57], notes: [62, 65, 69, 76, 74, 69, 65, 64] }, // Dm(add9)
      { bass: [46, 53], notes: [60, 62, 65, 69, 72, 69, 65, 62] }, // Bbmaj9
      { bass: [45, 52], notes: [61, 64, 69, 73, 69, 67, 64, 61] }, // A7sus -> A
    ],
  },
  {
    id: 'snowfall_reverie',
    name: 'Frostlight Reverie',
    subtitle: 'Airy F-major winter lullaby',
    bpm: 58,
    chords: [
      { bass: [53, 60], notes: [65, 69, 72, 76, 72, 69, 67, 69] }, // Fmaj7
      { bass: [48, 55], notes: [64, 67, 72, 74, 72, 67, 64, 67] }, // Cadd9
      { bass: [50, 57], notes: [62, 65, 69, 72, 76, 72, 69, 65] }, // Dm9
      { bass: [46, 53], notes: [62, 65, 69, 74, 72, 69, 65, 62] }, // Bbmaj7
      { bass: [45, 52], notes: [60, 64, 67, 72, 69, 67, 64, 60] }, // Am7
      { bass: [46, 53], notes: [62, 65, 69, 72, 74, 72, 69, 65] }, // Bbmaj9
      { bass: [48, 55], notes: [62, 65, 67, 72, 74, 72, 67, 64] }, // C9sus4 -> C
      { bass: [53, 60], notes: [65, 69, 72, 77, 76, 72, 69, 65] }, // Fmaj7
    ],
  },
  {
    id: 'midnight_drift',
    name: 'Midnight Drift',
    subtitle: 'Calm A-minor ambient keys for focus',
    bpm: 60,
    chords: [
      { bass: [45, 52], notes: [60, 64, 67, 71, 69, 67, 64, 60] }, // Am9
      { bass: [41, 48], notes: [57, 60, 64, 69, 67, 64, 60, 57] }, // Fmaj7
      { bass: [48, 55], notes: [60, 64, 67, 71, 74, 71, 67, 64] }, // Cmaj9
      { bass: [43, 50], notes: [59, 62, 67, 71, 69, 67, 62, 59] }, // G6
      { bass: [45, 52], notes: [60, 64, 69, 72, 71, 69, 64, 60] }, // Am
      { bass: [50, 57], notes: [60, 65, 69, 72, 69, 65, 64, 60] }, // Dm7
      { bass: [40, 47], notes: [59, 62, 64, 67, 71, 67, 64, 59] }, // Em7
      { bass: [45, 52], notes: [60, 64, 67, 72, 71, 67, 64, 60] }, // Am7
    ],
  },
];

export function getPianoPreset(id: string): PianoPresetDef {
  return PIANO_PRESETS.find((p) => p.id === id) ?? PIANO_PRESETS[0];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function sanitizeMusicSettings(raw: Partial<MusicSettings> | null | undefined): MusicSettings {
  const base = DEFAULT_MUSIC_SETTINGS;
  if (!raw || typeof raw !== 'object') return { ...base };
  const volumeNum = typeof raw.volume === 'number' && Number.isFinite(raw.volume) ? raw.volume : base.volume;
  const presetValid = PIANO_PRESETS.some((p) => p.id === raw.pianoPresetId);
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    source: raw.source === 'custom' ? 'custom' : 'piano',
    pianoPresetId: presetValid && raw.pianoPresetId ? raw.pianoPresetId : base.pianoPresetId,
    volume: Math.max(0, Math.min(1, Math.round(volumeNum * 100) / 100)),
    loopMode: raw.loopMode === 'one' ? 'one' : 'all',
    shuffle: Boolean(raw.shuffle),
    activeTrackId: typeof raw.activeTrackId === 'string' && raw.activeTrackId.trim() ? raw.activeTrackId : null,
  };
}

const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm'];

export function validateAudioFile(file: {
  name: string;
  type?: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const name = (file.name || '').trim();
  const lower = name.toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const hasAudioExt = ALLOWED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const hasAudioMime = mime.startsWith('audio/');

  if (!hasAudioExt && !hasAudioMime) {
    return {
      ok: false,
      error: `"${name || 'File'}" is not a supported audio file. Please add an MP3 or audio file.`,
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: `"${name || 'File'}" is empty.` };
  }
  if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
    return { ok: false, error: `"${name}" exceeds the 50 MB track limit.` };
  }
  return { ok: true };
}

export function formatTrackTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 64) : 'Custom Track';
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getNextTrackIndex(
  currentIndex: number,
  total: number,
  direction: 'next' | 'prev',
  loopMode: MusicLoopMode,
  shuffle: boolean,
  randomFn: () => number = Math.random
): number {
  if (total <= 0) return -1;
  if (total === 1) return 0;
  if (loopMode === 'one' && direction === 'next' && currentIndex >= 0 && currentIndex < total) {
    return currentIndex;
  }
  if (shuffle && direction === 'next') {
    const safeCurr = currentIndex >= 0 && currentIndex < total ? currentIndex : 0;
    let pick = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * (total - 1));
    if (pick >= safeCurr) pick += 1;
    return pick;
  }
  const safeCurr = currentIndex >= 0 && currentIndex < total ? currentIndex : 0;
  if (direction === 'next') {
    return (safeCurr + 1) % total;
  }
  return (safeCurr - 1 + total) % total;
}
