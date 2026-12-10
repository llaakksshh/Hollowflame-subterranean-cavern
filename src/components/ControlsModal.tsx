import React from 'react';
import { formatKeyBindLabel, VALID_GRENADE_KEYS } from '../game/rules';
import type {
  AttackTriggerMode,
  GraphicsQuality,
  JoystickMode,
  TouchControlSettings,
  TouchVisibilityMode,
} from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface ControlsModalProps {
  settings: TouchControlSettings;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  autoLowEnd: boolean;
  onUpdate: (patch: Partial<TouchControlSettings>) => void;
  onReset: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

export const ControlsModal: React.FC<ControlsModalProps> = ({
  settings,
  isFullscreen,
  fullscreenSupported,
  autoLowEnd,
  onUpdate,
  onReset,
  onToggleFullscreen,
  onClose,
}) => {
  const visibilityOptions: Array<{ value: TouchVisibilityMode; label: string }> = [
    { value: 'auto', label: 'Auto' },
    { value: 'on', label: 'Always On' },
    { value: 'off', label: 'Off' },
  ];

  const graphicsOptions: Array<{ value: GraphicsQuality; label: string }> = [
    { value: 'auto', label: autoLowEnd ? 'Auto (Low)' : 'Auto' },
    { value: 'low', label: 'Low-End' },
    { value: 'high', label: 'High' },
  ];

  const joystickModes: Array<{ value: JoystickMode; label: string }> = [
    { value: 'fixed', label: 'Fixed' },
    { value: 'floating', label: 'Floating' },
  ];

  const attackModes: Array<{ value: AttackTriggerMode; label: string }> = [
    { value: 'hold', label: 'Tap & Hold' },
    { value: 'tap', label: 'Tap Only' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(4, 4, 8, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Controls and Display Settings"
    >
      <div className="cave-panel w-full max-w-lg max-h-[90dvh] overflow-y-auto touch-pan-y rounded-[8px] p-5 sm:p-6">
        {/* Engraved Brass Corner Marks */}
        <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-amber-400/45" aria-hidden="true" />
        <span className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-amber-400/45" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-amber-400/45" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-amber-400/45" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-wider text-amber-100">
              Controls &amp; Display
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Tune touch sensitivity, grenade keybind, fullscreen, and performance.
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            aria-label="Close settings"
            className="iron-btn px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-[6px] text-stone-100 hover:text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>

        <div className="brass-divider mb-4" aria-hidden="true" />

        <div className="space-y-4">
          {/* Fullscreen Row */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-stone-100">Fullscreen Mode</div>
              <div className="text-xs text-stone-400">
                {fullscreenSupported
                  ? 'Expand the arena across your entire screen.'
                  : 'Install to Home Screen for true fullscreen on this device.'}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              className={`px-3.5 py-2 min-h-[40px] rounded-[6px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                isFullscreen
                  ? 'forge-cta'
                  : 'iron-btn text-amber-200 hover:text-amber-100'
              }`}
            >
              {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            </button>
          </div>

          {/* Install App (Android & iOS) */}
          <PWAInstallButton variant="settings" />

          <div className="brass-divider" aria-hidden="true" />

          {/* Grenade Throw Key Bind (Modern Tech Mode) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold tracking-wide text-cyan-200">
                Grenade Throw Key Bind
              </span>
              <span className="text-[11px] text-stone-400">
                Used to throw grenades in Modern Tech mode
              </span>
            </div>
            <div
              data-testid="grenade-key-group"
              className="grid grid-cols-5 gap-1.5 p-1 rounded-[6px] bg-[#070b12] border border-cyan-400/25"
            >
              {VALID_GRENADE_KEYS.map((code) => {
                const active = settings.grenadeKey === code;
                return (
                  <button
                    key={code}
                    type="button"
                    data-testid={`grenade-key-${code}`}
                    aria-pressed={active}
                    onClick={() => onUpdate({ grenadeKey: code })}
                    className={`py-2 px-1.5 min-h-[40px] rounded-[4px] font-mono-num text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'cyber-cta'
                        : 'text-stone-400 hover:text-cyan-200'
                    }`}
                  >
                    {formatKeyBindLabel(code)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Graphics & Performance */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold tracking-wide text-stone-300">
                Graphics &amp; Performance
              </span>
              <span className="text-[11px] text-stone-400">
                Low-End caps resolution &amp; effects for smooth FPS
              </span>
            </div>
            <div
              data-testid="graphics-quality-group"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-[6px] bg-[#08070c] border border-amber-200/15"
            >
              {graphicsOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`graphics-${opt.value}`}
                  aria-pressed={settings.graphicsQuality === opt.value}
                  onClick={() => onUpdate({ graphicsQuality: opt.value })}
                  className={`py-2 px-2 min-h-[40px] rounded-[4px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.graphicsQuality === opt.value
                      ? 'forge-cta font-bold'
                      : 'text-stone-400 hover:text-stone-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls Visibility */}
          <div>
            <div className="text-xs font-semibold tracking-wide text-stone-300 mb-2">
              On-Screen Touch Pad
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-[6px] bg-[#08070c] border border-amber-200/15">
              {visibilityOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdate({ visibility: opt.value })}
                  className={`py-2 px-2 min-h-[40px] rounded-[4px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.visibility === opt.value
                      ? 'forge-cta font-bold'
                      : 'text-stone-400 hover:text-stone-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders Grid (2 columns in landscape/desktop, 1 column on narrow portrait) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4 py-1">
            {/* Joystick Sensitivity */}
            <label className="block">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-stone-200">Joystick Sensitivity</span>
                <span
                  data-testid="setting-sensitivity-val"
                  className="font-mono-num font-bold text-amber-300"
                >
                  {settings.joystickSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                aria-label="Joystick Sensitivity"
                min={0.5}
                max={2.0}
                step={0.1}
                value={settings.joystickSensitivity}
                onChange={(e) =>
                  onUpdate({ joystickSensitivity: parseFloat(e.target.value) })
                }
                className="brass-slider w-full cursor-pointer"
              />
            </label>

            {/* Joystick Size */}
            <label className="block">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-stone-200">Joystick Size</span>
                <span
                  data-testid="setting-joysize-val"
                  className="font-mono-num font-bold text-amber-300"
                >
                  {settings.joystickSize}px
                </span>
              </div>
              <input
                type="range"
                aria-label="Joystick Size"
                min={88}
                max={156}
                step={4}
                value={settings.joystickSize}
                onChange={(e) =>
                  onUpdate({ joystickSize: parseInt(e.target.value, 10) })
                }
                className="brass-slider w-full cursor-pointer"
              />
            </label>

            {/* Attack Button Size */}
            <label className="block">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-stone-200">Attack Button Size</span>
                <span
                  data-testid="setting-atksize-val"
                  className="font-mono-num font-bold text-amber-300"
                >
                  {settings.attackSize}px
                </span>
              </div>
              <input
                type="range"
                aria-label="Attack Button Size"
                min={56}
                max={104}
                step={4}
                value={settings.attackSize}
                onChange={(e) =>
                  onUpdate({ attackSize: parseInt(e.target.value, 10) })
                }
                className="brass-slider w-full cursor-pointer"
              />
            </label>

            {/* Controls Opacity */}
            <label className="block">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-stone-200">Button Opacity</span>
                <span
                  data-testid="setting-opacity-val"
                  className="font-mono-num font-bold text-amber-300"
                >
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Button Opacity"
                min={0.3}
                max={1.0}
                step={0.05}
                value={settings.opacity}
                onChange={(e) =>
                  onUpdate({ opacity: parseFloat(e.target.value) })
                }
                className="brass-slider w-full cursor-pointer"
              />
            </label>
          </div>

          {/* Joystick Mode & Attack Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="text-xs font-semibold text-stone-300 mb-1.5">
                Joystick Behavior
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[6px] bg-[#08070c] border border-amber-200/15">
                {joystickModes.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => onUpdate({ joystickMode: m.value })}
                    className={`py-2 px-2 min-h-[40px] rounded-[4px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      settings.joystickMode === m.value
                        ? 'bg-[#1c1824] text-amber-300 border border-amber-500/45'
                        : 'text-stone-400 hover:text-stone-200 border border-transparent'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-stone-300 mb-1.5">
                Attack Trigger
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[6px] bg-[#08070c] border border-amber-200/15">
                {attackModes.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => onUpdate({ attackMode: m.value })}
                    className={`py-2 px-2 min-h-[40px] rounded-[4px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      settings.attackMode === m.value
                        ? 'bg-[#1c1824] text-amber-300 border border-amber-500/45'
                        : 'text-stone-400 hover:text-stone-200 border border-transparent'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="brass-divider" aria-hidden="true" />

          {/* Handedness + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={settings.swapHands}
              onClick={() => onUpdate({ swapHands: !settings.swapHands })}
              className={`iron-btn px-3.5 py-2 min-h-[40px] rounded-[6px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                settings.swapHands ? 'text-amber-300' : 'text-stone-300 hover:text-stone-100'
              }`}
              style={
                settings.swapHands
                  ? { borderColor: 'rgba(245, 185, 76, 0.56)' }
                  : undefined
              }
            >
              Swap Hands (Left-Handed): {settings.swapHands ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReset();
              }}
              className="px-3.5 py-2 min-h-[40px] rounded-[6px] text-stone-400 hover:text-amber-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Reset Defaults
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
