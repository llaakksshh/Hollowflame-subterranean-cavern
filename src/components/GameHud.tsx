import React from 'react';
import {
  getGrenadeDef,
  getMapDef,
  getWeaponDef,
  POTION_DEFS,
  START_BOOST_DEFS,
} from '../game/catalog';
import {
  formatKeyBindLabel,
  OVERDRIVE_DURATION,
  START_BOOST_DURATION,
  START_BOOST_OFFER_WINDOW,
} from '../game/rules';
import type { HudSnapshot, StartBoostKind } from '../game/types';
import { GrenadeArt } from './ItemArt';

interface GameHudProps {
  hud: HudSnapshot;
  hpBarRef: React.RefObject<HTMLDivElement | null>;
  ghostHpBarRef: React.RefObject<HTMLDivElement | null>;
  fuelBarRef: React.RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  nearbyPlayersCount: number;
  pendingSocialRequests: number;
  musicEnabled: boolean;
  onToggleFullscreen: () => void;
  onOpenSocial: () => void;
  onOpenMusic: () => void;
  onOpenControls: () => void;
  onOpenShop: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onThrowGrenade: () => void;
  onActivateStartBoost: (kind: StartBoostKind) => void;
}

const StartBoostIcon: React.FC<{ kind: StartBoostKind; color: string; className?: string }> = ({
  kind,
  color,
  className = 'w-5 h-5 shrink-0',
}) => {
  if (kind === 'headstart') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke={color} strokeWidth="2.1" aria-hidden="true">
        <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'magnet') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke={color} strokeWidth="2.2" aria-hidden="true">
        <path d="M6 4v8a6 6 0 0 0 12 0V4" strokeLinecap="round" />
        <path d="M4 4h4M16 4h4" strokeLinecap="round" />
        <path d="M6 8h3M15 8h3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke={color} strokeWidth="2.1" aria-hidden="true">
      <polygon points="12,2 15,9 22,9.5 16.5,14.5 18.2,21.5 12,17.8 5.8,21.5 7.5,14.5 2,9.5 9,9" strokeLinejoin="round" />
    </svg>
  );
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  hpBarRef,
  ghostHpBarRef,
  fuelBarRef,
  isFullscreen,
  nearbyPlayersCount,
  pendingSocialRequests,
  musicEnabled,
  onToggleFullscreen,
  onOpenSocial,
  onOpenMusic,
  onOpenControls,
  onOpenShop,
  onToggleMute,
  onPause,
  onRestart,
  onThrowGrenade,
  onActivateStartBoost,
}) => {
  const isCyber = hud.realm === 'cyber';
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const fuelPct = Math.max(0, Math.min(100, (hud.fuel / Math.max(1, hud.maxFuel)) * 100));
  const lowHp = hud.hp <= Math.round(hud.maxHp * 0.3);
  const lowFuel = hud.mode !== 'pvp' && hud.fuel <= 25;

  const activeMap = getMapDef(hud.selectedMap);
  const activeWeapon = getWeaponDef(hud.equippedWeapon);
  const activeGrenade = getGrenadeDef(hud.equippedGrenade);
  const activeStartBoostDef = hud.startBoostKind ? START_BOOST_DEFS[hud.startBoostKind] : null;
  const startBoostList = [
    START_BOOST_DEFS.headstart,
    START_BOOST_DEFS.magnet,
    START_BOOST_DEFS.overcharge,
  ];
  const startBoostPct =
    hud.startBoostTimer > 0
      ? Math.max(0, Math.min(100, (hud.startBoostTimer / START_BOOST_DURATION) * 100))
      : 0;
  const startOfferPct =
    hud.startBoostOfferTimer > 0
      ? Math.max(0, Math.min(100, (hud.startBoostOfferTimer / START_BOOST_OFFER_WINDOW) * 100))
      : 0;
  const sockets = [0, 1, 2, 3, 4];

  const railClass = isCyber ? 'hud-rail-cyber' : 'hud-rail';
  const btnClass = isCyber ? 'cyber-btn' : 'iron-btn';

  const overdrivePct = hud.overdriveActive
    ? Math.max(0, Math.min(100, (hud.overdriveTimer / OVERDRIVE_DURATION) * 100))
    : Math.max(
        0,
        Math.min(100, (hud.overdriveKills / Math.max(1, hud.overdriveThreshold)) * 100)
      );

  const activeBuffs: Array<{ label: string; seconds: number; color: string }> = [];
  if (hud.buffs.doublePowerTimer > 0) {
    activeBuffs.push({
      label: POTION_DEFS.double_power.shortLabel,
      seconds: hud.buffs.doublePowerTimer,
      color: POTION_DEFS.double_power.color,
    });
  }
  if (hud.buffs.doubleHpTimer > 0) {
    activeBuffs.push({
      label: POTION_DEFS.double_hp.shortLabel,
      seconds: hud.buffs.doubleHpTimer,
      color: POTION_DEFS.double_hp.color,
    });
  }
  if (hud.buffs.poisonTimer > 0) {
    activeBuffs.push({
      label: POTION_DEFS.poison.shortLabel,
      seconds: hud.buffs.poisonTimer,
      color: POTION_DEFS.poison.color,
    });
  }
  if (hud.buffs.hasteTimer > 0) {
    activeBuffs.push({
      label: POTION_DEFS.haste.shortLabel,
      seconds: hud.buffs.hasteTimer,
      color: POTION_DEFS.haste.color,
    });
  }
  if (hud.buffs.lanternSurgeTimer > 0) {
    activeBuffs.push({
      label: POTION_DEFS.lantern_surge.shortLabel,
      seconds: hud.buffs.lanternSurgeTimer,
      color: POTION_DEFS.lantern_surge.color,
    });
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Peripheral critical state vignettes */}
      {lowHp && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(168,28,36,0) 56%, rgba(145,24,32,0.38) 100%)',
          }}
        />
      )}

      {lowFuel && !lowHp && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(8,10,20,0) 50%, rgba(8,10,20,0.46) 100%)',
          }}
        />
      )}

      {/* Overdrive Vignette Edge */}
      {hud.overdriveActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            background: isCyber
              ? 'radial-gradient(circle at 50% 50%, rgba(56,198,217,0) 64%, rgba(56,198,217,0.22) 100%)'
              : 'radial-gradient(circle at 50% 50%, rgba(232,156,49,0) 64%, rgba(232,156,49,0.24) 100%)',
          }}
        />
      )}

      {/* PvP Respawn Overlay */}
      {hud.mode === 'pvp' && hud.pvpRespawnSeconds > 0 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className={`${railClass} rounded-[3px] px-6 py-4 text-center border-rose-500/60`}>
            <div className="font-display text-lg font-bold tracking-widest uppercase text-rose-300">
              Eliminated
            </div>
            <div className="font-mono-num text-sm text-stone-200 mt-1">
              Respawning in {hud.pvpRespawnSeconds}s...
            </div>
          </div>
        </div>
      )}

      <div
        data-testid="hud-topbar"
        className="flex items-start justify-between gap-2 sm:gap-3 p-2.5 sm:p-3.5 landscape-compact:px-3 landscape-compact:py-1.5 pt-[max(0.625rem,env(safe-area-inset-top))] landscape-compact:pt-[max(0.375rem,env(safe-area-inset-top))] pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))]"
      >
        {/* Top-Left: Edge-Anchored Vitals & Tactical Ordnance */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <div
            data-testid="hud-vitals-panel"
            className={`${railClass} rounded-[3px] px-2.5 py-2 sm:px-3 sm:py-2 landscape-compact:px-2.5 landscape-compact:py-1.5 w-[148px] sm:w-auto sm:min-w-[238px] landscape-compact:w-auto landscape-compact:min-w-0 landscape-compact:flex landscape-compact:items-center landscape-compact:gap-3`}
          >
            {/* Vitality Gauge */}
            <div className="mb-1.5 sm:mb-2 landscape-compact:mb-0 landscape-compact:w-[100px]">
              <div className="flex items-center justify-between gap-1.5 sm:gap-3 landscape-compact:gap-1 mb-1 landscape-compact:mb-0.5">
                <div className="flex items-center gap-1.5 landscape-compact:gap-1">
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 landscape-compact:w-3 landscape-compact:h-3 shrink-0" aria-hidden="true">
                    <path
                      d="M9 3h6v3l3.6 5.4A5 5 0 0 1 14.4 19H9.6a5 5 0 0 1-4.2-7.6L9 6V3z"
                      fill={hud.buffs.doubleHpTimer > 0 ? '#10b981' : '#d62849'}
                      stroke="#141118"
                      strokeWidth="2"
                    />
                    <path d="M9.5 11.5h5" stroke="#fbd1d8" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-stone-300">
                    HP
                  </span>
                  <div className="hidden sm:flex landscape-compact:hidden items-center gap-1 ml-0.5" aria-hidden="true">
                    {sockets.map((idx) => {
                      const segMin = (idx / 5) * hud.maxHp;
                      const segMax = ((idx + 1) / 5) * hud.maxHp;
                      const state =
                        hud.hp >= segMax ? 'full' : hud.hp > segMin ? 'cracked' : 'empty';
                      return (
                        <span
                          key={idx}
                          className="w-1.5 h-1.5 rotate-45 border"
                          style={{
                            borderColor:
                              state === 'empty'
                                ? 'rgba(168, 146, 114, 0.25)'
                                : 'rgba(250, 205, 211, 0.48)',
                            backgroundColor:
                              state === 'full'
                                ? hud.buffs.doubleHpTimer > 0
                                  ? '#10b981'
                                  : '#e13654'
                                : state === 'cracked'
                                  ? '#f0647a'
                                  : '#121017',
                            opacity: state === 'cracked' ? 0.68 : 1,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
                <span
                  data-testid="hud-hp"
                  className={`font-mono-num text-xs sm:text-[13px] landscape-compact:text-[11px] font-bold hud-text-shadow ${
                    hud.buffs.doubleHpTimer > 0
                      ? 'text-emerald-300'
                      : lowHp
                        ? 'text-rose-400'
                        : 'text-stone-100'
                  }`}
                >
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>

              <div className="relative h-1.5 sm:h-[7px] landscape-compact:h-1.5 w-full rounded-[1px] bg-[#090810] overflow-hidden border border-amber-200/15">
                <div
                  ref={ghostHpBarRef}
                  className="absolute inset-y-0 left-0 bg-[#f3d494]/75 origin-left"
                  style={{ width: '100%', transform: `scaleX(${hpPct / 100})` }}
                />
                <div
                  ref={hpBarRef}
                  className="absolute inset-y-0 left-0 origin-left"
                  style={{
                    width: '100%',
                    transform: `scaleX(${hpPct / 100})`,
                    background:
                      hud.buffs.doubleHpTimer > 0
                        ? 'linear-gradient(90deg, #0b875f 0%, #34c995 100%)'
                        : 'linear-gradient(90deg, #b0183a 0%, #e13654 100%)',
                  }}
                />
              </div>
            </div>

            {/* Torch / Core Gauge */}
            <div className="landscape-compact:w-[88px]">
              <div className="flex items-center justify-between gap-1.5 sm:gap-3 landscape-compact:gap-1 mb-1 landscape-compact:mb-0.5">
                <div className="flex items-center gap-1.5 landscape-compact:gap-1">
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 landscape-compact:w-3 landscape-compact:h-3 shrink-0" aria-hidden="true">
                    <path
                      d="M8 6h8l1.5 4.5-2 8.5h-7l-2-8.5L8 6z"
                      fill="#1a1822"
                      stroke={isCyber ? '#7ad8e6' : '#d6b287'}
                      strokeWidth="1.6"
                    />
                    <path d="M12 9.5c2 2 2 4.5 0 6-2-1.5-2-4 0-6z" fill={isCyber ? '#38c6d9' : '#e89c31'} />
                  </svg>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-stone-300">
                    {isCyber ? 'Core' : 'Lantern'}
                  </span>
                </div>
                <span
                  data-testid="hud-fuel"
                  className={`font-mono-num text-xs sm:text-[13px] landscape-compact:text-[11px] font-bold hud-text-shadow ${
                    lowFuel ? 'text-amber-400' : isCyber ? 'text-[#9ee0ec]' : 'text-[#f2d28a]'
                  }`}
                >
                  {hud.fuel}%
                </span>
              </div>

              <div className="relative h-1.5 sm:h-[7px] landscape-compact:h-1.5 w-full rounded-[1px] bg-[#090810] overflow-hidden border border-amber-200/15">
                <div
                  ref={fuelBarRef}
                  className="absolute inset-y-0 left-0 origin-left"
                  style={{
                    width: '100%',
                    transform: `scaleX(${fuelPct / 100})`,
                    background: isCyber
                      ? 'linear-gradient(90deg, #1986a3 0%, #38c6d9 65%, #c8f1f7 100%)'
                      : 'linear-gradient(90deg, #a6530a 0%, #e89c31 58%, #f8df8c 100%)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Modern Tech Grenade Tactical Slot (Desktop + Mobile clickable) */}
          {isCyber && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-grenade-slot"
              disabled={hud.grenadeAmmo <= 0 || hud.grenadeCooldown > 0}
              onClick={(e) => {
                e.currentTarget.blur();
                onThrowGrenade();
              }}
              className={`pointer-events-auto hud-rail-cyber rounded-[3px] px-2.5 py-1.5 landscape-compact:py-1 flex items-center justify-between gap-2.5 text-left transition-opacity cursor-pointer ${
                hud.grenadeAmmo <= 0 || hud.grenadeCooldown > 0
                  ? 'opacity-65 cursor-default'
                  : 'hover:border-[#7ad8e6]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <GrenadeArt grenade={activeGrenade} className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#9ee0ec] truncate leading-tight">
                    {activeGrenade.name}
                  </div>
                  <div className="text-[10px] font-mono-num text-stone-300 leading-tight">
                    <span data-testid="hud-grenade-ammo" className="text-[#e89c31] font-bold">
                      {hud.grenadeAmmo}/{hud.maxGrenadeAmmo}
                    </span>
                    {hud.grenadeCooldown > 0 ? ` · ${hud.grenadeCooldown.toFixed(1)}s` : ' · Ready'}
                  </div>
                </div>
              </div>
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#07111a] border border-[#38c6d9]/50 font-mono-num text-[10px] font-bold text-[#9ee0ec] shrink-0">
                {formatKeyBindLabel(hud.grenadeKey)}
              </span>
            </button>
          )}

          {/* Active Power Potion Buffs (clean rectangular edge tags, zero pill badges) */}
          {activeBuffs.length > 0 && (
            <div data-testid="hud-active-buffs" className="flex flex-wrap items-center gap-1.5">
              {activeBuffs.map((b) => (
                <div
                  key={b.label}
                  className="px-2 py-0.5 rounded-[2px] bg-[#0b0a12]/90 border text-[10px] sm:text-[11px] font-mono-num font-bold hud-text-shadow"
                  style={{ borderColor: `${b.color}88`, color: b.color }}
                >
                  {b.label} {b.seconds}s
                </div>
              ))}
            </div>
          )}

          {/* Active Map & Weapon Whisper */}
          <div className="hidden md:flex landscape-compact:hidden items-center gap-2 px-0.5 text-[11px] text-stone-300/85 hud-text-shadow">
            <span
              className={`font-display font-semibold tracking-wide ${
                isCyber ? 'text-[#8adceb]' : 'text-[#e5c589]'
              }`}
            >
              {hud.mode === 'pvp' ? 'PvP Duel Pit' : activeMap.name}
            </span>
            <span className="text-stone-500" aria-hidden="true">·</span>
            <span className="text-stone-400">{activeWeapon.name}</span>
            {hud.roomCode && (
              <>
                <span className="text-stone-500" aria-hidden="true">·</span>
                <span className="font-mono-num text-sky-300">Room {hud.roomCode}</span>
              </>
            )}
          </div>
        </div>

        {/* Top-Center: Slim Overdrive Gauge OR PvP Scoreboard */}
        <div className="hidden sm:flex landscape-compact:flex flex-col items-center gap-1.5 min-w-[196px] max-w-[270px] landscape-compact:min-w-[136px] landscape-compact:max-w-[180px] flex-1">
          {hud.mode === 'pvp' ? (
            <div
              data-testid="hud-pvp-scoreboard"
              className={`${railClass} rounded-[3px] px-3.5 py-1.5 landscape-compact:px-2.5 landscape-compact:py-1 text-center w-full border-rose-500/45`}
            >
              <div className="text-[10px] landscape-compact:hidden font-bold uppercase tracking-[0.18em] text-rose-300">
                PvP · First to {hud.pvpTargetKills} KOs
              </div>
              <div className="flex items-center justify-center gap-3 landscape-compact:gap-2 mt-0.5 font-mono-num text-xs sm:text-sm landscape-compact:text-[11px] font-bold">
                <span className="text-emerald-300">KOs {hud.pvpKills}</span>
                <span className="text-stone-500">/</span>
                <span className="text-rose-300">D {hud.pvpDeaths}</span>
                <span className="landscape-compact:hidden text-stone-500">·</span>
                <span className="landscape-compact:hidden text-sky-300">{hud.remotePlayerCount + 1}</span>
              </div>
            </div>
          ) : (
            <div
              data-testid="hud-overdrive-bar"
              className={`${railClass} rounded-[3px] px-3 py-1.5 landscape-compact:px-2 landscape-compact:py-1 w-full ${
                hud.overdriveActive ? (isCyber ? 'border-[#38c6d9]' : 'border-[#f1cf7a]') : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] landscape-compact:text-[9px] font-bold uppercase tracking-widest mb-1 landscape-compact:mb-0.5">
                <span
                  className={
                    hud.overdriveActive
                      ? isCyber
                        ? 'text-[#9ee0ec]'
                        : 'text-[#f8df8c]'
                      : isCyber
                        ? 'text-[#8adceb]/90'
                        : 'text-[#e5c589]/90'
                  }
                >
                  {hud.overdriveActive ? 'OVERDRIVE' : 'Overdrive'}
                </span>
                <span
                  data-testid="hud-overdrive-value"
                  className="font-mono-num font-bold text-stone-200"
                >
                  {hud.overdriveActive
                    ? `${hud.overdriveTimer.toFixed(1)}s`
                    : `${hud.overdriveKills}/${hud.overdriveThreshold}`}
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-[1px] bg-[#080810] overflow-hidden border border-amber-200/15">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${overdrivePct}%`,
                    background: hud.overdriveActive
                      ? isCyber
                        ? 'linear-gradient(90deg, #1986a3 0%, #38c6d9 55%, #dff6fa 100%)'
                        : 'linear-gradient(90deg, #d47f18 0%, #f1cf7a 60%, #faf2de 100%)'
                      : isCyber
                        ? 'linear-gradient(90deg, #165e78 0%, #38c6d9 100%)'
                        : 'linear-gradient(90deg, #8a4b14 0%, #e89c31 100%)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Active 15-Second Opening Launch Boost-Up Timer */}
          {activeStartBoostDef && hud.startBoostTimer > 0 && (
            <div
              data-testid="hud-active-start-boost"
              data-boost-kind={activeStartBoostDef.kind}
              className={`${railClass} rounded-[3px] px-3 py-1.5 landscape-compact:px-2 landscape-compact:py-1 w-full animate-combo-pop`}
              style={{ borderColor: `${activeStartBoostDef.color}cc` }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <StartBoostIcon
                    kind={activeStartBoostDef.kind}
                    color={activeStartBoostDef.color}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span className="truncate" style={{ color: activeStartBoostDef.color }}>
                    {activeStartBoostDef.name}
                  </span>
                </div>
                <span
                  data-testid="hud-active-start-boost-timer"
                  className="font-mono-num text-stone-100 shrink-0"
                >
                  {hud.startBoostTimer.toFixed(1)}s
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-[1px] bg-[#080810] overflow-hidden">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${startBoostPct}%`,
                    backgroundColor: activeStartBoostDef.color,
                  }}
                />
              </div>
            </div>
          )}

          {/* Combo Streak Banner */}
          {hud.comboBanner && (
            <div
              key={hud.comboBanner}
              data-testid="hud-combo-banner"
              className="animate-combo-pop px-3.5 py-1 rounded-[3px] bg-[#140e08]/92 border border-[#e89c31]/75 font-display text-xs sm:text-sm font-extrabold tracking-widest uppercase text-[#f8df8c] hud-text-shadow"
            >
              {hud.comboBanner}
            </div>
          )}
        </div>

        {/* Top-Right: Compact Numeric Stats & Edge Utility Controls */}
        <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-start sm:gap-2 landscape-compact:flex-row landscape-compact:items-center landscape-compact:gap-1.5 min-w-0">
          <div
            data-testid="hud-stats-panel"
            className={`${railClass} rounded-[3px] px-2.5 py-1.5 sm:px-3 sm:py-1.5 landscape-compact:px-2 landscape-compact:py-1 flex items-center gap-2 sm:gap-3 landscape-compact:gap-2`}
          >
            {/* Gold */}
            <div className="flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="#d99a1e" stroke="#f8e39c" strokeWidth="1.6" />
                <rect x="11" y="8.5" width="2" height="7" fill="#fbf2d0" />
              </svg>
              <div>
                <div className="text-[9px] landscape-compact:hidden font-bold uppercase tracking-widest text-stone-400 leading-none mb-0.5">
                  Gold
                </div>
                <div
                  data-testid="hud-coins"
                  className="font-mono-num text-xs sm:text-sm landscape-compact:text-xs font-bold leading-none text-[#f3cf7a] hud-text-shadow"
                >
                  {hud.coins}
                </div>
              </div>
            </div>

            <div className="w-px h-5 landscape-compact:h-4 bg-amber-200/18" aria-hidden="true" />

            {/* Kills */}
            <div className="flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0 text-rose-400" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path d="M5 19L19 5M14 5h5v5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6 14l4 4" strokeLinecap="round" />
              </svg>
              <div>
                <div className="text-[9px] landscape-compact:hidden font-bold uppercase tracking-widest text-stone-400 leading-none mb-0.5">
                  Kills
                </div>
                <div
                  data-testid="hud-kills"
                  className="font-mono-num text-xs sm:text-sm landscape-compact:text-xs font-bold leading-none text-rose-300 hud-text-shadow"
                >
                  {hud.mode === 'pvp' ? hud.pvpKills : hud.kills}
                </div>
              </div>
            </div>

            <div className="hidden md:block w-px h-5 bg-amber-200/18" aria-hidden="true" />

            {/* Crystals */}
            <div className="hidden md:flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <polygon
                  points="12,2 19,9 16,21 8,21 5,9"
                  fill={isCyber ? '#1986a3' : '#2d7fb8'}
                  stroke="#bae6fd"
                  strokeWidth="1.6"
                />
              </svg>
              <div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-stone-400 leading-none mb-0.5">
                  Gem
                </div>
                <div
                  data-testid="hud-crystals"
                  className="font-mono-num text-sm font-bold leading-none text-sky-300 hud-text-shadow"
                >
                  {hud.crystals}
                </div>
              </div>
            </div>

            <div className="w-px h-5 landscape-compact:h-4 bg-amber-200/18" aria-hidden="true" />

            {/* Score */}
            <div>
              <div className="text-[9px] landscape-compact:hidden font-bold uppercase tracking-widest text-stone-400 leading-none mb-0.5">
                Score
              </div>
              <div
                data-testid="hud-score"
                className="font-mono-num text-xs sm:text-sm landscape-compact:text-xs font-bold leading-none text-stone-100 hud-text-shadow"
              >
                {hud.score}
              </div>
            </div>
          </div>

          {/* Utility Controls */}
          <div className="flex items-center gap-1 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-social-btn"
              aria-label="Open AoE Radar and Friends"
              title="AoE Radar & Friends"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSocial();
              }}
              className={`${btnClass} relative px-2 h-8 sm:h-9 landscape-compact:h-8 rounded-[3px] flex items-center gap-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                pendingSocialRequests > 0
                  ? 'text-emerald-300 border-emerald-400/70'
                  : isCyber
                    ? 'text-[#8adceb] hover:text-[#dcf5fa]'
                    : 'text-sky-300 hover:text-[#f2d28a]'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="4" />
                <path d="M12 12L17 7" strokeLinecap="round" />
              </svg>
              <span className="hidden md:inline landscape-compact:hidden">
                {nearbyPlayersCount > 0 ? `AoE ${nearbyPlayersCount}` : 'AoE'}
              </span>
              {pendingSocialRequests > 0 && (
                <span className="w-1.5 h-1.5 bg-emerald-400 shrink-0" />
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-music-btn"
              aria-label="Background Music and MP3 Player"
              title="Background Music & MP3s"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMusic();
              }}
              className={`${btnClass} w-8 h-8 sm:w-9 sm:h-9 landscape-compact:w-8 landscape-compact:h-8 rounded-[3px] flex items-center justify-center cursor-pointer shrink-0 ${
                musicEnabled
                  ? isCyber
                    ? 'text-[#7ad8e6]'
                    : 'text-[#f1cf7a]'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M9 18V5l12-2v13" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Open shop (B)"
              title="Armory [B]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenShop();
              }}
              className={`${btnClass} px-2 sm:px-2.5 h-8 sm:h-9 landscape-compact:h-8 rounded-[3px] flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                isCyber ? 'text-[#9ee0ec]' : 'text-[#f1cf7a]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 7h12l1 12H5L6 7z" />
                <path d="M9 7a3 3 0 0 1 6 0" />
              </svg>
              <span className="landscape-compact:hidden">Shop</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Controls and display settings"
              title="Controls & Touch Settings"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenControls();
              }}
              className={`${btnClass} w-8 h-8 sm:w-9 sm:h-9 landscape-compact:w-8 landscape-compact:h-8 rounded-[3px] flex items-center justify-center text-stone-200 hover:text-[#f1cf7a] cursor-pointer`}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              aria-pressed={isFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              className={`${btnClass} w-8 h-8 sm:w-9 sm:h-9 landscape-compact:w-8 landscape-compact:h-8 rounded-[3px] flex items-center justify-center cursor-pointer ${
                isFullscreen ? 'text-[#f1cf7a]' : 'text-stone-200 hover:text-[#f1cf7a]'
              }`}
            >
              {isFullscreen ? (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              title={hud.muted ? 'Unmute [M]' : 'Mute [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className={`${btnClass} hidden sm:flex landscape-compact:flex w-8 h-8 sm:w-9 sm:h-9 landscape-compact:w-8 landscape-compact:h-8 rounded-[3px] items-center justify-center text-stone-200 hover:text-[#f1cf7a] cursor-pointer`}
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game (P)"
              title="Pause [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className={`${btnClass} w-8 h-8 sm:w-9 sm:h-9 landscape-compact:w-8 landscape-compact:h-8 rounded-[3px] flex items-center justify-center text-stone-200 hover:text-[#f1cf7a] cursor-pointer`}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>

            {hud.mode === 'solo' && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart run (R)"
                title="Restart [R]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className={`${btnClass} hidden sm:flex landscape-compact:hidden w-9 h-9 rounded-[3px] items-center justify-center text-stone-200 hover:text-[#f1cf7a] cursor-pointer`}
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact Mobile Overdrive Bar (Portrait only so landscape stays unobstructed) */}
      {hud.mode !== 'pvp' && (
        <div className="sm:hidden landscape-compact:hidden px-2.5 mt-1 space-y-1.5">
          <div className={`${railClass} rounded-[3px] px-2.5 py-1.5 flex items-center gap-2.5`}>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                hud.overdriveActive ? 'text-[#f8df8c]' : 'text-[#e5c589]'
              }`}
            >
              {hud.overdriveActive ? `OVERDRIVE ${hud.overdriveTimer.toFixed(1)}s` : 'Overdrive'}
            </span>
            <div className="flex-1 h-1.5 rounded-[1px] bg-[#080810] overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${overdrivePct}%`,
                  background: isCyber ? '#38c6d9' : '#e89c31',
                }}
              />
            </div>
            <span className="font-mono-num text-[10px] text-stone-200 font-bold shrink-0">
              {hud.overdriveKills}/{hud.overdriveThreshold}
            </span>
          </div>

          {activeStartBoostDef && hud.startBoostTimer > 0 && (
            <div
              className={`${railClass} rounded-[3px] px-2.5 py-1 flex items-center gap-2`}
              style={{ borderColor: `${activeStartBoostDef.color}cc` }}
            >
              <StartBoostIcon
                kind={activeStartBoostDef.kind}
                color={activeStartBoostDef.color}
                className="w-3.5 h-3.5 shrink-0"
              />
              <span
                className="text-[10px] font-bold uppercase tracking-wider shrink-0"
                style={{ color: activeStartBoostDef.color }}
              >
                {activeStartBoostDef.name}
              </span>
              <div className="flex-1 h-1.5 rounded-[1px] bg-[#080810] overflow-hidden">
                <div
                  className="h-full"
                  style={{ width: `${startBoostPct}%`, backgroundColor: activeStartBoostDef.color }}
                />
              </div>
              <span className="font-mono-num text-[10px] text-stone-100 font-bold shrink-0">
                {hud.startBoostTimer.toFixed(1)}s
              </span>
            </div>
          )}
        </div>
      )}

      {/* Opening 15-Second Launch Boost-Up Selector (first 8s of Solo/Co-Op run) */}
      {hud.startBoostAvailable && (
        <div
          data-testid="start-boost-bar"
          className="fixed left-1/2 -translate-x-1/2 top-[134px] sm:top-auto sm:bottom-5 landscape-compact:top-auto landscape-compact:bottom-2 z-20 pointer-events-auto w-[min(94vw,520px)] landscape-compact:w-[min(80vw,440px)] animate-combo-pop"
        >
          <div
            className={`${railClass} rounded-[4px] px-3 py-2.5 sm:px-3.5 sm:py-3 landscape-compact:py-1.5 overflow-hidden`}
            style={{
              borderColor: isCyber ? 'rgba(92, 218, 236, 0.65)' : 'rgba(202, 236, 248, 0.62)',
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span
                className={`font-display text-xs sm:text-sm font-bold uppercase tracking-[0.14em] ${
                  isCyber ? 'text-[#9ee0ec]' : 'text-[#eaf8fc]'
                }`}
              >
                Launch Boost-Up · First 15s
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#c4e4f0]">
                {hud.startBoostOfferTimer.toFixed(1)}s
              </span>
            </div>

            <div className="h-1 w-full rounded-[1px] bg-[#040c14] overflow-hidden mb-2">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${startOfferPct}%`,
                  background: isCyber
                    ? 'linear-gradient(90deg, #1986a3 0%, #6ee6f8 100%)'
                    : 'linear-gradient(90deg, #2d7c98 0%, #c8f0fc 100%)',
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {startBoostList.map((boost) => (
                <button
                  key={boost.kind}
                  type="button"
                  tabIndex={-1}
                  data-testid={`start-boost-btn-${boost.kind}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onActivateStartBoost(boost.kind);
                  }}
                  className="group relative rounded-[3px] px-2 py-2 sm:px-2.5 sm:py-2 bg-[#071420]/92 hover:bg-[#102436] border text-left transition-transform active:scale-95 cursor-pointer flex flex-col gap-1"
                  style={{ borderColor: `${boost.color}88` }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <StartBoostIcon
                      kind={boost.kind}
                      color={boost.color}
                      className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0"
                    />
                    <span
                      className="px-1.5 py-0.5 rounded-[2px] bg-[#080810]/85 border font-mono-num text-[10px] font-bold leading-none"
                      style={{ borderColor: `${boost.color}66`, color: boost.color }}
                    >
                      [{boost.keyHint}]
                    </span>
                  </div>
                  <div
                    className="font-display text-xs sm:text-[13px] font-bold leading-tight truncate"
                    style={{ color: boost.color }}
                  >
                    {boost.name}
                  </div>
                  <div className="text-[10px] text-stone-300 leading-tight line-clamp-2">
                    {boost.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
