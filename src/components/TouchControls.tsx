import React, { useEffect, useRef, useState } from 'react';
import { computeJoystickVector } from '../game/rules';
import type { GameRealm, TouchControlSettings } from '../game/types';

interface TouchControlsProps {
  settings: TouchControlSettings;
  realm: GameRealm;
  isRanged: boolean;
  grenadeAmmo: number;
  grenadeCooldown: number;
  onMove: (x: number, y: number) => void;
  onAttackChange: (held: boolean, autoRepeat: boolean) => void;
  onThrowGrenade: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  settings,
  realm,
  isRanged,
  grenadeAmmo,
  grenadeCooldown,
  onMove,
  onAttackChange,
  onThrowGrenade,
}) => {
  const isCyber = realm === 'cyber';
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);

  const movePointerIdRef = useRef<number | null>(null);
  const attackPointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [joystickActive, setJoystickActive] = useState(false);
  const [attackActive, setAttackActive] = useState(false);
  const [grenadeActive, setGrenadeActive] = useState(false);

  const joySize = settings.joystickSize;
  const knobSize = Math.round(joySize * 0.42);
  const maxKnobRadius = Math.max(24, Math.round(joySize * 0.36));
  const atkSize = settings.attackSize;
  const atkIconSize = Math.max(20, Math.round(atkSize * 0.36));
  const autoRepeat = settings.attackMode === 'hold';

  // Release inputs cleanly if controls unmount (e.g. pause / shop / controls modal / game over)
  useEffect(() => {
    return () => {
      onMove(0, 0);
      onAttackChange(false, true);
    };
  }, [onMove, onAttackChange]);

  const setKnobOffset = (x: number, y: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  };

  const setFloatingRingOffset = (x: number, y: number) => {
    if (ringRef.current) {
      ringRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  };

  const resetJoystick = () => {
    movePointerIdRef.current = null;
    setJoystickActive(false);
    setKnobOffset(0, 0);
    setFloatingRingOffset(0, 0);
    onMove(0, 0);
  };

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const s = settingsRef.current;
    const radius = Math.max(24, Math.round(s.joystickSize * 0.36));
    const dx = clientX - originRef.current.x;
    const dy = clientY - originRef.current.y;
    const vec = computeJoystickVector(dx, dy, radius, 0.14, s.joystickSensitivity);
    setKnobOffset(vec.knobX, vec.knobY);
    onMove(vec.x, vec.y);
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();

    const ring = ringRef.current;
    if (!ring) return;
    const ringRect = ring.getBoundingClientRect();
    const restCenterX = ringRect.left + ringRect.width / 2;
    const restCenterY = ringRect.top + ringRect.height / 2;

    if (settingsRef.current.joystickMode === 'floating') {
      const offsetX = Math.max(-44, Math.min(44, e.clientX - restCenterX));
      const offsetY = Math.max(-36, Math.min(36, e.clientY - restCenterY));
      setFloatingRingOffset(offsetX, offsetY);
      originRef.current = {
        x: restCenterX + offsetX,
        y: restCenterY + offsetY,
      };
    } else {
      originRef.current = {
        x: restCenterX,
        y: restCenterY,
      };
    }

    movePointerIdRef.current = e.pointerId;
    setJoystickActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in tests may not support capture
    }
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failures on synthetic events
    }
    resetJoystick();
  };

  const handleAttackPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (attackPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();

    attackPointerIdRef.current = e.pointerId;
    setAttackActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events fallback
    }
    onAttackChange(true, settingsRef.current.attackMode === 'hold');
  };

  const handleAttackPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (attackPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failures
    }
    attackPointerIdRef.current = null;
    setAttackActive(false);
    onAttackChange(false, settingsRef.current.attackMode === 'hold');
  };

  const zonePadding = settings.joystickMode === 'floating' ? 20 : 0;

  return (
    <div
      data-testid="touch-controls"
      className={`fixed inset-x-0 bottom-0 z-20 pointer-events-none select-none flex items-end justify-between px-4 sm:px-7 landscape-compact:px-4 pb-[max(1rem,env(safe-area-inset-bottom))] landscape-compact:pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] ${
        settings.swapHands ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      {/* Engraved Brass Compass Virtual Joystick */}
      <div
        ref={zoneRef}
        role="application"
        aria-label="Movement joystick"
        data-testid="touch-joystick"
        onPointerDown={handlePadPointerDown}
        onPointerMove={handlePadPointerMove}
        onPointerUp={handlePadPointerUp}
        onPointerCancel={handlePadPointerUp}
        onLostPointerCapture={() => {
          if (movePointerIdRef.current !== null) resetJoystick();
        }}
        className="pointer-events-auto relative flex items-center justify-center touch-none cursor-pointer"
        style={{
          width: `${joySize + zonePadding * 2}px`,
          height: `${joySize + zonePadding * 2}px`,
          margin: zonePadding > 0 ? `-${zonePadding}px` : undefined,
          opacity: settings.opacity,
        }}
      >
        <div
          ref={ringRef}
          data-testid="touch-joystick-ring"
          className="relative rounded-full flex items-center justify-center pointer-events-none"
          style={{
            width: `${joySize}px`,
            height: `${joySize}px`,
            background: joystickActive
              ? 'radial-gradient(circle, rgba(24, 20, 31, 0.78) 0%, rgba(11, 10, 16, 0.88) 100%)'
              : 'radial-gradient(circle, rgba(16, 14, 22, 0.62) 0%, rgba(9, 8, 13, 0.72) 100%)',
            border: joystickActive
              ? '2px solid rgba(246, 185, 59, 0.82)'
              : '1.5px solid rgba(208, 171, 108, 0.42)',
            boxShadow:
              '0 10px 26px rgba(0, 0, 0, 0.72), inset 0 0 18px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 228, 174, 0.16)',
            willChange: 'transform',
          }}
        >
          {/* Engraved 8-point Brass Compass Rose */}
          <svg
            viewBox="0 0 128 128"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <circle
              cx="64"
              cy="64"
              r="58"
              fill="none"
              stroke="rgba(208, 171, 108, 0.22)"
              strokeWidth="1"
            />
            <circle
              cx="64"
              cy="64"
              r={Math.min(48, Math.round((maxKnobRadius / (joySize / 2)) * 64))}
              fill="none"
              stroke="rgba(208, 171, 108, 0.18)"
              strokeWidth="1.2"
              strokeDasharray="3 5"
            />
            {/* Cardinal brass diamonds */}
            <polygon points="64,7 67.5,14 64,17 60.5,14" fill="rgba(246, 185, 59, 0.65)" />
            <polygon points="64,121 67.5,114 64,111 60.5,114" fill="rgba(246, 185, 59, 0.65)" />
            <polygon points="7,64 14,60.5 17,64 14,67.5" fill="rgba(246, 185, 59, 0.65)" />
            <polygon points="121,64 114,60.5 111,64 114,67.5" fill="rgba(246, 185, 59, 0.65)" />
            {/* Intercardinal etched ticks */}
            <line x1="25" y1="25" x2="30" y2="30" stroke="rgba(208, 171, 108, 0.35)" strokeWidth="1.4" />
            <line x1="103" y1="25" x2="98" y2="30" stroke="rgba(208, 171, 108, 0.35)" strokeWidth="1.4" />
            <line x1="25" y1="103" x2="30" y2="98" stroke="rgba(208, 171, 108, 0.35)" strokeWidth="1.4" />
            <line x1="103" y1="103" x2="98" y2="98" stroke="rgba(208, 171, 108, 0.35)" strokeWidth="1.4" />
          </svg>

          {/* Burnished Brass Thumbstick Orb */}
          <div
            ref={knobRef}
            className="rounded-full pointer-events-none flex items-center justify-center"
            style={{
              width: `${knobSize}px`,
              height: `${knobSize}px`,
              background: joystickActive
                ? 'radial-gradient(circle at 36% 32%, #fef08a 0%, #d98216 62%, #5c2a06 100%)'
                : 'radial-gradient(circle at 36% 32%, #e4c287 0%, #6d573d 68%, #1e1915 100%)',
              border: '2px solid rgba(254, 240, 138, 0.68)',
              boxShadow: '0 6px 14px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
              willChange: 'transform',
            }}
          >
            <div className="w-2.5 h-2.5 rotate-45 bg-amber-100/45" />
          </div>
        </div>
      </div>

      {/* Right-Hand Action Cluster: Grenade (Modern Tech) + Main Fire/Strike Medallion */}
      <div
        className={`flex items-end gap-3 ${
          settings.swapHands ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {isCyber && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Throw Grenade"
            data-testid="touch-grenade"
            disabled={grenadeAmmo <= 0 || grenadeCooldown > 0}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setGrenadeActive(true);
              onThrowGrenade();
            }}
            onPointerUp={() => setGrenadeActive(false)}
            onPointerCancel={() => setGrenadeActive(false)}
            onClick={(e) => {
              e.currentTarget.blur();
              if (e.detail === 0) onThrowGrenade();
            }}
            className={`pointer-events-auto relative rounded-full flex flex-col items-center justify-center touch-none cursor-pointer transition-transform duration-100 ${
              grenadeActive ? 'scale-90' : 'scale-100'
            }`}
            style={{
              width: `${Math.max(48, Math.round(atkSize * 0.72))}px`,
              height: `${Math.max(48, Math.round(atkSize * 0.72))}px`,
              opacity:
                grenadeAmmo <= 0 || grenadeCooldown > 0
                  ? settings.opacity * 0.45
                  : settings.opacity,
              background:
                'radial-gradient(circle at 38% 32%, #fb923c 0%, #9a3412 64%, #1c100c 100%)',
              border: '2px solid rgba(254, 215, 170, 0.85)',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.76)',
            }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-amber-50 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
              <circle cx="12" cy="14" r="6" />
              <path d="M10 8V5h4v3M14 5l3 2" strokeLinecap="round" />
            </svg>
            <span className="font-mono-num text-[10px] font-extrabold text-amber-100 leading-none">
              {grenadeAmmo}
            </span>
          </button>
        )}

        {/* Forged Rune-Blade / Cyber-Blaster Attack Medallion */}
        <button
          type="button"
          tabIndex={-1}
          aria-label={isRanged ? 'Fire weapon' : 'Attack'}
          data-testid="touch-attack"
          onPointerDown={handleAttackPointerDown}
          onPointerUp={handleAttackPointerUp}
          onPointerCancel={handleAttackPointerUp}
          onLostPointerCapture={() => {
            if (attackPointerIdRef.current !== null) {
              attackPointerIdRef.current = null;
              setAttackActive(false);
              onAttackChange(false, autoRepeat);
            }
          }}
          onClick={(e) => {
            e.currentTarget.blur();
            if (e.detail === 0) {
              onAttackChange(true, autoRepeat);
              window.setTimeout(() => onAttackChange(false, autoRepeat), 60);
            }
          }}
          className={`pointer-events-auto relative rounded-full flex flex-col items-center justify-center gap-0.5 touch-none cursor-pointer transition-transform duration-100 ${
            attackActive ? 'scale-92' : 'scale-100'
          }`}
          style={{
            width: `${atkSize}px`,
            height: `${atkSize}px`,
            opacity: settings.opacity,
            background: isRanged
              ? attackActive
                ? 'radial-gradient(circle at 38% 32%, #a5f3fc 0%, #0284c7 62%, #082f49 100%)'
                : 'radial-gradient(circle at 38% 32%, #06b6d4 0%, #0369a1 66%, #071929 100%)'
              : attackActive
                ? 'radial-gradient(circle at 38% 32%, #fde047 0%, #d97706 62%, #5c2406 100%)'
                : 'radial-gradient(circle at 38% 32%, #d98216 0%, #7c360c 66%, #1c1410 100%)',
            border: isRanged
              ? attackActive
                ? '2.5px solid rgba(224, 242, 254, 0.96)'
                : '2px solid rgba(34, 211, 238, 0.85)'
              : attackActive
                ? '2.5px solid rgba(254, 249, 195, 0.96)'
                : '2px solid rgba(246, 185, 59, 0.72)',
            boxShadow: isRanged
              ? attackActive
                ? '0 2px 20px rgba(34, 211, 238, 0.65), inset 0 2px 10px rgba(0, 0, 0, 0.45)'
                : '0 10px 24px rgba(0, 0, 0, 0.76), inset 0 1px 0 rgba(165, 243, 252, 0.45)'
              : attackActive
                ? '0 2px 18px rgba(245, 158, 11, 0.62), inset 0 2px 10px rgba(0, 0, 0, 0.45)'
                : '0 10px 24px rgba(0, 0, 0, 0.76), inset 0 1px 0 rgba(254, 240, 138, 0.45)',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            style={{ width: `${atkIconSize}px`, height: `${atkIconSize}px` }}
            className="text-amber-50 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
            aria-hidden="true"
          >
            {isRanged ? (
              <>
                <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="2.1" fill="none" />
                <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="#67e8f9" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="12" cy="12" r="2" fill="#ecfeff" />
              </>
            ) : (
              <>
                <path
                  d="M5 19L19 5M14 5h5v5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path d="M6 14l4 4" stroke="#fde68a" strokeWidth="2.4" strokeLinecap="round" />
              </>
            )}
          </svg>
          {atkSize >= 66 && (
            <span className="font-display text-[9px] font-bold uppercase tracking-widest text-amber-100 hud-text-shadow leading-none">
              {isRanged ? 'Fire' : 'Strike'}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
