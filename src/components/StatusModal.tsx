import React from 'react';
import { getMapDef } from '../game/catalog';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenShop: () => void;
  onOpenControls: () => void;
  onTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onOpenShop,
  onOpenControls,
  onTitle,
}) => {
  const isPaused = hud.phase === 'paused';
  const isPvpEnd = !isPaused && hud.mode === 'pvp';
  const activeMap = getMapDef(hud.selectedMap);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(4, 4, 8, 0.8)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isPaused ? 'Game Paused' : isPvpEnd ? 'PvP Match Finished' : 'Expedition Ended'}
    >
      <div className="cave-panel w-full max-w-md max-h-[90dvh] overflow-y-auto touch-pan-y rounded-[8px] p-6 sm:p-7 text-center">
        <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-sky-200/55" aria-hidden="true" />
        <span className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-sky-200/55" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-sky-200/55" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-sky-200/55" aria-hidden="true" />

        {/* Atmospheric Lantern / Trophy Emblem */}
        <div className="flex justify-center mb-3" aria-hidden="true">
          <svg viewBox="0 0 64 64" className="w-12 h-12">
            <circle
              cx="32"
              cy="34"
              r="24"
              fill={
                isPaused || isPvpEnd
                  ? 'rgba(118,224,255,0.2)'
                  : 'rgba(225,29,72,0.14)'
              }
            />
            <circle cx="32" cy="12" r="4" fill="none" stroke="#b6e4f2" strokeWidth="2" />
            <path
              d="M21 20 L32 15 L43 20 L40 50 L24 50 Z"
              fill="#0a1622"
              stroke={isPaused || isPvpEnd ? '#dcf4fc' : '#7b97a6'}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {isPaused || isPvpEnd ? (
              <>
                <path d="M32 26 C36 31 37 39 32 43 C27 39 28 31 32 26 Z" fill="#5fd4f4" />
                <path d="M32 30 C34.5 33 34.8 38 32 40.5 C29.2 38 29.5 33 32 30 Z" fill="#f0fdff" />
              </>
            ) : (
              <>
                <path d="M32 43 L32 35" stroke="#a8a29e" strokeWidth="2" strokeLinecap="round" />
                <path d="M32 32 C30 28 35 26 33 22" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.65" />
              </>
            )}
          </svg>
        </div>

        <h2 className="font-display text-2xl font-bold tracking-wider text-[#eef9fd] mb-1">
          {isPaused
            ? 'Expedition Paused'
            : isPvpEnd
              ? `${hud.pvpWinnerName || 'Champion'} Wins!`
              : 'Extinguished in the Dark'}
        </h2>
        <p className="text-xs sm:text-sm text-stone-400 mb-4">
          {isPaused
            ? `${hud.mode === 'pvp' ? 'PvP Duel Pit' : activeMap.name} · Your lantern waits.`
            : isPvpEnd
              ? 'Compact PvP Duel Pit concluded.'
              : `${activeMap.name} · The cavern claimed your flame.`}
        </p>

        <div className="brass-divider mb-5" aria-hidden="true" />

        {/* Expedition Ledger Summary */}
        <div className="grid grid-cols-3 divide-x divide-amber-200/15 py-2 mb-5">
          <div className="px-2">
            <div className="text-[11px] uppercase tracking-widest text-stone-400 mb-1">
              {hud.mode === 'pvp' ? 'KOs' : 'Mob Kills'}
            </div>
            <div className="font-mono-num text-xl font-bold text-rose-300">
              {hud.mode === 'pvp' ? hud.pvpKills : hud.kills}
            </div>
          </div>

          <div className="px-2">
            <div className="text-[11px] uppercase tracking-widest text-stone-400 mb-1">
              Gold
            </div>
            <div className="font-mono-num text-xl font-bold text-yellow-300">
              {hud.coins}
            </div>
          </div>

          <div className="px-2">
            <div className="text-[11px] uppercase tracking-widest text-stone-400 mb-1">
              {hud.mode === 'pvp' ? 'Deaths' : 'Score'}
            </div>
            <div className="font-mono-num text-xl font-bold text-amber-300">
              {hud.mode === 'pvp' ? hud.pvpDeaths : hud.score}
            </div>
          </div>
        </div>

        {hud.bestScore > 0 && hud.mode !== 'pvp' && (
          <div className="text-xs text-stone-400 mb-5">
            Best Record <span className="font-mono-num text-amber-200 font-bold">{hud.bestScore}</span>
            <span className="mx-2 text-amber-500/40" aria-hidden="true">·</span>
            Total Slain <span className="font-mono-num text-stone-200 font-bold">{hud.totalKills}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="forge-cta px-6 py-2.5 min-h-[44px] rounded-[6px] font-display font-bold text-sm tracking-wider uppercase cursor-pointer whitespace-nowrap shrink-0"
            >
              Resume
            </button>
          ) : hud.mode === 'solo' ? (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="forge-cta px-6 py-2.5 min-h-[44px] rounded-[6px] font-display font-bold text-sm tracking-wider uppercase cursor-pointer whitespace-nowrap shrink-0"
            >
              Try Again
            </button>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenShop();
            }}
            className="iron-btn px-4 py-2.5 min-h-[44px] rounded-[6px] text-amber-200 hover:text-amber-100 font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            Armory
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenControls();
            }}
            className="iron-btn px-4 py-2.5 min-h-[44px] rounded-[6px] text-stone-200 hover:text-amber-200 font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            Controls
          </button>

          {isPaused && hud.mode === 'solo' && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="iron-btn px-4 py-2.5 min-h-[44px] rounded-[6px] text-stone-200 hover:text-amber-200 font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="px-4 py-2.5 min-h-[44px] rounded-[6px] text-stone-400 hover:text-stone-100 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {hud.mode === 'solo' ? 'Lobby' : 'Leave Match'}
          </button>
        </div>
      </div>
    </div>
  );
};
