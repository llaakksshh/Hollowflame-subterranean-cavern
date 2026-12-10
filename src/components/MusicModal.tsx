import React, { useRef, useState } from 'react';
import {
  formatDuration,
  formatFileSize,
  PIANO_PRESETS,
  type CustomTrackMeta,
  type MusicLoopMode,
  type MusicSettings,
  type MusicSourceMode,
} from '../game/musicLogic';
import type { MusicPlaybackSnapshot } from '../game/musicPlayer';
import type { GameRealm } from '../game/types';

interface MusicModalProps {
  realm: GameRealm;
  settings: MusicSettings;
  playback: MusicPlaybackSnapshot;
  tracks: CustomTrackMeta[];
  uploadError: string | null;
  globalMuted: boolean;
  onUpdateSettings: (patch: Partial<MusicSettings>) => void;
  onSelectPianoPreset: (presetId: string) => void;
  onSelectCustomTrack: (trackId: string) => void;
  onStepTrack: (direction: 'next' | 'prev') => void;
  onSeekCustom: (seconds: number) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onDeleteTrack: (trackId: string) => void;
  onToggleGlobalMute: () => void;
  onClose: () => void;
}

export const MusicModal: React.FC<MusicModalProps> = ({
  realm,
  settings,
  playback,
  tracks,
  uploadError,
  globalMuted,
  onUpdateSettings,
  onSelectPianoPreset,
  onSelectCustomTrack,
  onStepTrack,
  onSeekCustom,
  onUploadFiles,
  onDeleteTrack,
  onToggleGlobalMute,
  onClose,
}) => {
  const isCyber = realm === 'cyber';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const panelClass = isCyber ? 'cyber-panel' : 'cave-panel';
  const plateClass = isCyber ? 'cyber-plate' : 'obsidian-plate';
  const ctaClass = isCyber ? 'cyber-cta' : 'forge-cta';
  const btnClass = isCyber ? 'cyber-btn' : 'iron-btn';
  const accentText = isCyber ? 'text-cyan-300' : 'text-amber-300';
  const accentBorder = isCyber ? 'border-cyan-400/55' : 'border-amber-400/55';

  const handleSourceSwitch = (source: MusicSourceMode) => {
    onUpdateSettings({ source, enabled: true });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

  const isCustomActive = settings.source === 'custom' && tracks.length > 0;
  const loopNext: MusicLoopMode = settings.loopMode === 'all' ? 'one' : 'all';

  return (
    <div
      data-testid="music-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(4, 4, 8, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Background Music Player"
    >
      <div
        className={`${panelClass} w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-[8px] p-4 sm:p-6`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2
              className={`font-display text-xl sm:text-2xl font-bold tracking-wider ${
                isCyber ? 'text-cyan-100' : 'text-amber-100'
              }`}
            >
              Background Music
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 mt-0.5">
              Relax with soft felt piano or load your own MP3 tracks saved locally on this device.
            </p>
          </div>
          <button
            type="button"
            data-testid="close-music-modal-btn"
            onClick={onClose}
            className={`${btnClass} px-3.5 py-2 min-h-[40px] rounded-[6px] text-stone-200 hover:text-amber-200 text-xs font-semibold cursor-pointer shrink-0`}
          >
            Done
          </button>
        </div>

        {globalMuted && (
          <div className="mb-3 px-3 py-2 rounded-[6px] bg-amber-950/65 border border-amber-400/50 flex items-center justify-between gap-2 text-xs text-amber-100">
            <span>Game audio is currently muted (M). Unmute to hear background music.</span>
            <button
              type="button"
              onClick={onToggleGlobalMute}
              className={`${ctaClass} px-2.5 py-1 rounded-[4px] text-[11px] font-bold uppercase cursor-pointer shrink-0`}
            >
              Unmute
            </button>
          </div>
        )}

        {/* Now Playing Deck */}
        <div className={`${plateClass} rounded-[6px] p-3.5 mb-3 space-y-3`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-stone-400">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    playback.isPlaying ? 'bg-emerald-400' : 'bg-stone-500'
                  }`}
                />
                <span>
                  {playback.isPlaying
                    ? 'Now Playing'
                    : settings.enabled
                      ? 'Ready to Play'
                      : 'Paused'}
                </span>
              </div>
              <div
                data-testid="music-now-playing"
                className={`font-display text-sm sm:text-base font-bold truncate mt-0.5 ${
                  isCyber ? 'text-cyan-100' : 'text-amber-100'
                }`}
              >
                {playback.activeTitle}
              </div>
            </div>

            {/* Playback Transport Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              {isCustomActive && (
                <button
                  type="button"
                  data-testid="music-prev-btn"
                  aria-label="Previous track"
                  onClick={() => onStepTrack('prev')}
                  className={`${btnClass} w-9 h-9 rounded-[5px] flex items-center justify-center text-stone-200 hover:text-amber-200 cursor-pointer`}
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
                    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                  </svg>
                </button>
              )}

              <button
                type="button"
                data-testid="music-play-pause-btn"
                onClick={() => onUpdateSettings({ enabled: !settings.enabled })}
                className={`${ctaClass} px-4 h-9 rounded-[5px] font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer`}
              >
                {settings.enabled ? (
                  <>
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="5" width="4" height="14" rx="1" />
                      <rect x="14" y="5" width="4" height="14" rx="1" />
                    </svg>
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
                      <polygon points="7,5 19,12 7,19" />
                    </svg>
                    <span>Play</span>
                  </>
                )}
              </button>

              {isCustomActive && (
                <button
                  type="button"
                  data-testid="music-next-btn"
                  aria-label="Next track"
                  onClick={() => onStepTrack('next')}
                  className={`${btnClass} w-9 h-9 rounded-[5px] flex items-center justify-center text-stone-200 hover:text-amber-200 cursor-pointer`}
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
                    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                  </svg>
                </button>
              )}

              {isCustomActive && (
                <>
                  <button
                    type="button"
                    data-testid="music-loop-btn"
                    title={settings.loopMode === 'one' ? 'Repeat One Track' : 'Loop Playlist'}
                    onClick={() => onUpdateSettings({ loopMode: loopNext })}
                    className={`${btnClass} px-2.5 h-9 rounded-[5px] text-[11px] font-bold cursor-pointer ${
                      settings.loopMode === 'one' ? accentText : 'text-stone-300'
                    }`}
                  >
                    {settings.loopMode === 'one' ? 'Loop 1' : 'Loop All'}
                  </button>
                  <button
                    type="button"
                    data-testid="music-shuffle-btn"
                    aria-pressed={settings.shuffle}
                    onClick={() => onUpdateSettings({ shuffle: !settings.shuffle })}
                    className={`${btnClass} px-2.5 h-9 rounded-[5px] text-[11px] font-bold cursor-pointer ${
                      settings.shuffle ? accentText : 'text-stone-400'
                    }`}
                  >
                    Shuffle
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Scrub Bar for Custom MP3 Playback */}
          {isCustomActive && playback.durationSec > 0 && (
            <div className="flex items-center gap-2.5">
              <span className="font-mono-num text-[11px] text-stone-400 w-9 text-right shrink-0">
                {formatDuration(playback.currentTimeSec)}
              </span>
              <input
                type="range"
                aria-label="Track progress"
                min={0}
                max={Math.max(1, Math.floor(playback.durationSec))}
                step={1}
                value={Math.min(Math.floor(playback.durationSec), Math.floor(playback.currentTimeSec))}
                onChange={(e) => onSeekCustom(Number(e.target.value))}
                className="brass-slider flex-1 cursor-pointer"
              />
              <span className="font-mono-num text-[11px] text-stone-400 w-9 shrink-0">
                {formatDuration(playback.durationSec)}
              </span>
            </div>
          )}

          {/* Music Volume Slider */}
          <label className="flex items-center gap-3">
            <span className="text-xs font-semibold text-stone-300 shrink-0 w-24">
              Music Volume
            </span>
            <input
              type="range"
              data-testid="music-volume-slider"
              aria-label="Background Music Volume"
              min={0}
              max={1}
              step={0.02}
              value={settings.volume}
              onChange={(e) => onUpdateSettings({ volume: parseFloat(e.target.value) })}
              className="brass-slider flex-1 cursor-pointer"
            />
            <span
              data-testid="music-volume-val"
              className={`font-mono-num text-xs font-bold w-10 text-right shrink-0 ${accentText}`}
            >
              {Math.round(settings.volume * 100)}%
            </span>
          </label>
        </div>

        {/* Source Switcher: Built-in Soft Piano vs My MP3 Files */}
        <div className="grid grid-cols-2 gap-1.5 mb-3">
          <button
            type="button"
            data-testid="music-source-piano"
            onClick={() => handleSourceSwitch('piano')}
            className={`py-2 px-3 rounded-[6px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
              settings.source === 'piano'
                ? `${isCyber ? 'bg-cyan-950/75 text-cyan-100' : 'bg-amber-950/70 text-amber-100'} ${accentBorder}`
                : 'bg-[#0b0a11] border-white/10 text-stone-400 hover:text-stone-200'
            }`}
          >
            Soft Piano ({PIANO_PRESETS.length})
          </button>
          <button
            type="button"
            data-testid="music-source-custom"
            onClick={() => handleSourceSwitch('custom')}
            className={`py-2 px-3 rounded-[6px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
              settings.source === 'custom'
                ? `${isCyber ? 'bg-cyan-950/75 text-cyan-100' : 'bg-amber-950/70 text-amber-100'} ${accentBorder}`
                : 'bg-[#0b0a11] border-white/10 text-stone-400 hover:text-stone-200'
            }`}
          >
            My MP3s ({tracks.length})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto touch-pan-y pr-1 space-y-2.5">
          {settings.source === 'piano' ? (
            <div data-testid="piano-presets-list" className="space-y-2">
              {PIANO_PRESETS.map((preset) => {
                const active = settings.pianoPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`piano-preset-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => onSelectPianoPreset(preset.id)}
                    className={`w-full text-left rounded-[6px] p-3 border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      active
                        ? `${isCyber ? 'bg-cyan-950/50 border-cyan-400/70' : 'bg-amber-950/45 border-amber-400/75'}`
                        : 'bg-black/45 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-stone-100 truncate">
                          {preset.name}
                        </span>
                        <span className="font-mono-num text-[10px] text-stone-400">
                          {preset.bpm} BPM
                        </span>
                      </div>
                      <div className="text-xs text-stone-400 mt-0.5">{preset.subtitle}</div>
                    </div>
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider shrink-0 ${
                        active ? accentText : 'text-stone-400'
                      }`}
                    >
                      {active && settings.enabled ? 'Playing' : active ? 'Selected' : 'Play'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Upload / Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`rounded-[6px] p-4 border-2 border-dashed text-center transition-colors ${
                  dragOver
                    ? isCyber
                      ? 'border-cyan-300 bg-cyan-950/45'
                      : 'border-amber-300 bg-amber-950/45'
                    : 'border-white/20 bg-black/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  data-testid="mp3-file-input"
                  type="file"
                  accept=".mp3,audio/mpeg,audio/*"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="font-display text-sm font-bold text-stone-100">
                  Add Your Own MP3 Music
                </div>
                <p className="text-xs text-stone-400 mt-1 mb-3">
                  Select or drag &amp; drop one or more MP3 files. Saved locally in your browser for background play.
                </p>
                <button
                  type="button"
                  data-testid="add-mp3-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className={`${ctaClass} px-4 py-2 rounded-[6px] font-display text-xs font-bold uppercase tracking-wider cursor-pointer`}
                >
                  Choose MP3 Files
                </button>
              </div>

              {uploadError && (
                <div
                  data-testid="music-upload-error"
                  className="px-3 py-2 rounded-[5px] bg-rose-950/75 border border-rose-500/50 text-xs text-rose-200"
                >
                  {uploadError}
                </div>
              )}

              {/* Saved Custom MP3 Playlist */}
              {tracks.length === 0 ? (
                <div
                  data-testid="custom-mp3-empty"
                  className="py-6 px-4 text-center rounded-[6px] bg-black/35 border border-white/10 text-xs text-stone-400"
                >
                  No MP3 tracks added yet. Soft Piano will keep playing until you upload an MP3 above.
                </div>
              ) : (
                <div data-testid="custom-mp3-list" className="space-y-2">
                  {tracks.map((track, idx) => {
                    const isActive = playback.activeTrackId === track.id;
                    return (
                      <div
                        key={track.id}
                        data-testid={`custom-track-row-${track.id}`}
                        className={`rounded-[6px] p-2.5 border flex items-center justify-between gap-2.5 ${
                          isActive
                            ? isCyber
                              ? 'bg-cyan-950/50 border-cyan-400/70'
                              : 'bg-amber-950/45 border-amber-400/75'
                            : 'bg-black/50 border-white/12'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectCustomTrack(track.id)}
                          className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                        >
                          <span className="font-mono-num text-xs text-stone-400 w-5 flex items-center justify-center shrink-0">
                            {isActive && playback.isPlaying ? (
                              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-amber-300" fill="currentColor" aria-hidden="true">
                                <rect x="2" y="6" width="2.5" height="8" rx="0.6" />
                                <rect x="6.75" y="2" width="2.5" height="12" rx="0.6" />
                                <rect x="11.5" y="5" width="2.5" height="9" rx="0.6" />
                              </svg>
                            ) : (
                              `${idx + 1}`
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-stone-100 truncate">
                              {track.name}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] font-mono-num text-stone-400">
                              <span>{formatDuration(track.durationSec)}</span>
                              <span>·</span>
                              <span>{formatFileSize(track.sizeBytes)}</span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectCustomTrack(track.id)}
                            className={`${btnClass} px-2.5 py-1.5 rounded-[5px] text-[11px] font-bold cursor-pointer ${
                              isActive ? accentText : 'text-stone-200'
                            }`}
                          >
                            {isActive && playback.isPlaying ? 'Playing' : 'Play'}
                          </button>
                          <button
                            type="button"
                            data-testid={`remove-track-${track.id}`}
                            aria-label={`Remove ${track.name}`}
                            onClick={() => onDeleteTrack(track.id)}
                            className="px-2 py-1.5 rounded-[5px] bg-stone-900/90 hover:text-rose-300 border border-white/10 text-[11px] text-stone-400 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
