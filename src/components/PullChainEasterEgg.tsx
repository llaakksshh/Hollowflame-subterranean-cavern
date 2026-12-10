import React, { useRef, useState } from 'react';
import type { GameRealm } from '../game/types';

interface PullChainEasterEggProps {
  realm: GameRealm;
  lowPowerMode: boolean;
  onToggleRealm: () => void;
}

const PULL_TRIGGER_PX = 22;
const MAX_PULL_PX = 42;

export const PullChainEasterEgg: React.FC<PullChainEasterEggProps> = ({
  realm,
  lowPowerMode,
  onToggleRealm,
}) => {
  const isCyber = realm === 'cyber';
  const [pullPx, setPullPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [sparking, setSparking] = useState(false);
  const [hovered, setHovered] = useState(false);

  const pointerIdRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const didDragTriggerRef = useRef(false);
  const movedEnoughRef = useRef(false);

  const triggerSwitch = () => {
    setSparking(true);
    window.setTimeout(() => setSparking(false), 480);
    onToggleRealm();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    didDragTriggerRef.current = false;
    movedEnoughRef.current = false;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in tests may not support capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dy = Math.max(0, Math.min(MAX_PULL_PX, e.clientY - startYRef.current));
    if (dy > 5) movedEnoughRef.current = true;
    setPullPx(dy);
    if (dy >= PULL_TRIGGER_PX && !didDragTriggerRef.current) {
      didDragTriggerRef.current = true;
      triggerSwitch();
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic capture release
    }
    pointerIdRef.current = null;
    setDragging(false);
    setPullPx(0);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    // If user dragged down and already triggered, don't double-toggle on click release
    if (didDragTriggerRef.current) {
      didDragTriggerRef.current = false;
      return;
    }
    // Tap/click also gives a quick tactile pull and switches realm
    setPullPx(16);
    triggerSwitch();
    window.setTimeout(() => setPullPx(0), 190);
  };

  const cordColor = isCyber ? '#38bdf8' : '#d6b287';
  const filamentColor = isCyber ? '#22d3ee' : '#fbbf24';
  const bulbGlassStroke = isCyber ? 'rgba(34, 211, 238, 0.78)' : 'rgba(246, 185, 59, 0.72)';

  return (
    <div
      className="fixed top-0 right-3 sm:right-[42%] lg:right-[46%] z-30 pointer-events-auto flex flex-col items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        data-testid="tech-easter-egg-pull"
        aria-label={
          isCyber
            ? 'Pull overhead cord to return to Subterranean Cavern'
            : 'Pull mysterious overhead bulb chain'
        }
        title={isCyber ? 'Pull cord to return to Cavern' : 'Pull cord...'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onClick={handleClick}
        className="group relative flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-grab active:cursor-grabbing touch-none bg-transparent border-0 p-0"
      >
        {/* Ceiling Socket Plate */}
        <div
          className="w-8 h-2 rounded-b-[4px] border-x border-b"
          style={{
            backgroundColor: isCyber ? '#0f172a' : '#1c1814',
            borderColor: isCyber ? 'rgba(34, 211, 238, 0.45)' : 'rgba(208, 171, 108, 0.35)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.8)',
          }}
        />

        {/* Swinging Hanging Bulb & Pull Chain Assembly */}
        <div
          className={`flex flex-col items-center origin-top ${
            !lowPowerMode && !dragging ? 'animate-chain-sway' : ''
          }`}
          style={{
            transform: `translate3d(0, ${pullPx.toFixed(1)}px, 0)`,
            transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1.4, 0.36, 1)',
          }}
        >
          {/* Upper Ceiling Cord */}
          <div
            className="w-[2px] h-7 sm:h-10 landscape-compact:h-5"
            style={{
              background: isCyber
                ? 'linear-gradient(180deg, #1e293b 0%, #38bdf8 100%)'
                : 'linear-gradient(180deg, #3f3428 0%, #c89f63 100%)',
            }}
          />

          {/* Compact Edison / Plasma Filament Bulb */}
          <div className="relative flex items-center justify-center -mt-0.5">
            {/* Soft Bulb Glow Halo */}
            <div
              className="absolute w-11 h-11 rounded-full pointer-events-none transition-opacity duration-200"
              style={{
                background: isCyber
                  ? 'radial-gradient(circle, rgba(34, 211, 238, 0.36) 0%, rgba(34, 211, 238, 0) 70%)'
                  : 'radial-gradient(circle, rgba(251, 191, 36, 0.28) 0%, rgba(251, 191, 36, 0) 70%)',
                opacity: hovered || dragging || isCyber ? 1 : 0.65,
              }}
            />

            {/* Spark Ring Burst on Switch */}
            {sparking && (
              <div
                className="absolute w-14 h-14 rounded-full pointer-events-none border-2 animate-ping"
                style={{ borderColor: filamentColor }}
              />
            )}

            <svg
              viewBox="0 0 36 44"
              className="w-7 h-8 sm:w-8 sm:h-9 landscape-compact:w-6 landscape-compact:h-7 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]"
              aria-hidden="true"
            >
              {/* Threaded Brass / Titanium Cap */}
              <rect
                x="13"
                y="1"
                width="10"
                height="7"
                rx="1.5"
                fill={isCyber ? '#1e293b' : '#785a32'}
                stroke={cordColor}
                strokeWidth="1.2"
              />
              <line x1="13" y1="3.5" x2="23" y2="3.5" stroke={cordColor} strokeWidth="0.9" />
              <line x1="13" y1="6" x2="23" y2="6" stroke={cordColor} strokeWidth="0.9" />

              {/* Bulb Glass */}
              <path
                d="M12 8 C7 12, 7 21, 12 25 C14 27, 14.5 29.5, 18 29.5 C21.5 29.5, 22 27, 24 25 C29 21, 29 12, 24 8 Z"
                fill={isCyber ? 'rgba(8, 47, 73, 0.85)' : 'rgba(30, 22, 12, 0.85)'}
                stroke={bulbGlassStroke}
                strokeWidth="1.4"
              />

              {/* Glowing Filament / Plasma Core */}
              {isCyber ? (
                <path
                  d="M15 11 L15 17 L18 14.5 L21 17 L21 11 M18 14.5 L18 24"
                  fill="none"
                  stroke="#67e8f9"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M15 10 L15 18 Q18 22 21 18 L21 10 M16 17 L20 17"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              )}

              {/* Subtle Glass Highlight */}
              <path
                d="M11.5 13 C10.5 16, 11 19, 12.8 21"
                fill="none"
                stroke="#ffffff"
                strokeOpacity="0.4"
                strokeWidth="1.2"
                strokeLinecap="round"
              />

              {/* Beaded Pull Chain Descending from Bulb */}
              <line
                x1="18"
                y1="29.5"
                x2="18"
                y2="37"
                stroke={cordColor}
                strokeWidth="1.5"
                strokeDasharray="1.8 1.8"
              />
              {/* Knurled Pull Fob */}
              <polygon
                points="18,36.5 21.5,40 18,43.5 14.5,40"
                fill={filamentColor}
                stroke="#090a10"
                strokeWidth="1.1"
              />
            </svg>
          </div>
        </div>

        {/* Whisper Tooltip only on Hover/Drag so it remains a true Easter Egg */}
        {(hovered || dragging) && (
          <span
            className="mt-1 px-2 py-0.5 rounded-[4px] text-[10px] font-bold tracking-wider uppercase whitespace-nowrap pointer-events-none hud-text-shadow"
            style={{
              backgroundColor: isCyber ? 'rgba(6, 18, 30, 0.94)' : 'rgba(18, 14, 10, 0.94)',
              border: `1px solid ${isCyber ? 'rgba(34, 211, 238, 0.55)' : 'rgba(246, 185, 59, 0.45)'}`,
              color: isCyber ? '#67e8f9' : '#fde68a',
            }}
          >
            {dragging && pullPx >= PULL_TRIGGER_PX
              ? 'Switching...'
              : isCyber
                ? 'Pull · Return to Cavern'
                : 'Pull Cord...'}
          </span>
        )}
      </button>
    </div>
  );
};
