import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MUSIC_SETTINGS,
  formatDuration,
  formatFileSize,
  formatTrackTitle,
  getNextTrackIndex,
  getPianoPreset,
  MAX_CUSTOM_AUDIO_BYTES,
  midiToFreq,
  PIANO_PRESETS,
  sanitizeMusicSettings,
  validateAudioFile,
} from './musicLogic';

test('midiToFreq computes accurate standard concert pitch frequencies', () => {
  assert.equal(Math.round(midiToFreq(69) * 100) / 100, 440);
  assert.equal(Math.round(midiToFreq(60) * 100) / 100, 261.63);
  assert.equal(Math.round(midiToFreq(81) * 100) / 100, 880);
});

test('PIANO_PRESETS provides 3 curated soft piano progressions with valid chords', () => {
  assert.equal(PIANO_PRESETS.length, 3);
  for (const preset of PIANO_PRESETS) {
    assert.ok(preset.bpm >= 50 && preset.bpm <= 75);
    assert.ok(preset.chords.length >= 4);
    for (const chord of preset.chords) {
      assert.ok(chord.bass.length >= 1);
      assert.ok(chord.notes.length >= 4);
    }
  }
  assert.equal(getPianoPreset('unknown_id').id, PIANO_PRESETS[0].id);
});

test('validateAudioFile accepts valid MP3 and audio files and rejects invalid or oversized files', () => {
  assert.equal(
    validateAudioFile({ name: 'chill_lofi.mp3', type: 'audio/mpeg', size: 3_500_000 }).ok,
    true
  );
  assert.equal(
    validateAudioFile({ name: 'piano_theme.MP3', type: '', size: 120_000 }).ok,
    true
  );
  assert.equal(
    validateAudioFile({ name: 'notes.txt', type: 'text/plain', size: 1024 }).ok,
    false
  );
  assert.equal(
    validateAudioFile({ name: 'empty.mp3', type: 'audio/mpeg', size: 0 }).ok,
    false
  );
  assert.equal(
    validateAudioFile({
      name: 'huge.mp3',
      type: 'audio/mpeg',
      size: MAX_CUSTOM_AUDIO_BYTES + 1,
    }).ok,
    false
  );
});

test('formatTrackTitle, formatDuration, and formatFileSize format cleanly', () => {
  assert.equal(formatTrackTitle('01_soft_moonlight_sonata.mp3'), '01 soft moonlight sonata');
  assert.equal(formatDuration(185), '3:05');
  assert.equal(formatDuration(null), '--:--');
  assert.equal(formatFileSize(512 * 1024), '512 KB');
  assert.equal(formatFileSize(4.25 * 1024 * 1024), '4.3 MB');
});

test('sanitizeMusicSettings clamps volume and getNextTrackIndex handles loop, wrap, and shuffle', () => {
  const sanitized = sanitizeMusicSettings({
    enabled: false,
    source: 'custom',
    volume: 4.5,
    loopMode: 'one',
    shuffle: true,
    pianoPresetId: 'nonexistent',
  });
  assert.equal(sanitized.enabled, false);
  assert.equal(sanitized.source, 'custom');
  assert.equal(sanitized.volume, 1);
  assert.equal(sanitized.loopMode, 'one');
  assert.equal(sanitized.pianoPresetId, DEFAULT_MUSIC_SETTINGS.pianoPresetId);

  assert.equal(getNextTrackIndex(2, 3, 'next', 'all', false), 0);
  assert.equal(getNextTrackIndex(0, 3, 'prev', 'all', false), 2);
  assert.equal(getNextTrackIndex(1, 3, 'next', 'one', false), 1);

  const shuffled = getNextTrackIndex(1, 4, 'next', 'all', true, () => 0.5);
  assert.notEqual(shuffled, 1);
  assert.ok(shuffled >= 0 && shuffled < 4);
});
