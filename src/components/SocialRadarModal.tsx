import React, { useEffect, useState } from 'react';
import { getMapDef } from '../game/catalog';
import {
  AOE_RADIUS_OPTIONS,
  BEACON_SECTORS,
  bearingToCompassDirection,
  formatAccuracyLabel,
  formatDistanceLabel,
  formatGpsCoordinatesLabel,
  type AoeRadiusKm,
} from '../game/social';
import type {
  GameRealm,
  GpsPermissionState,
  MapId,
  NearbyPlayerSummary,
  PlayerSocialProfile,
  SocialStateSnapshot,
} from '../game/types';

type SocialTab = 'radar' | 'friends' | 'requests';

interface SocialRadarModalProps {
  realm: GameRealm;
  selectedMap: MapId;
  lowPowerMode: boolean;
  connected: boolean;
  profile: PlayerSocialProfile;
  social: SocialStateSnapshot;
  socialError: string | null;
  gpsBusy: boolean;
  gpsPermission: GpsPermissionState;
  gpsLiveTracking: boolean;
  initialTab?: SocialTab;
  onUpdateUsername: (username: string) => void;
  onToggleAoe: (enabled: boolean) => void;
  onToggleGpsOnly: (gpsOnly: boolean) => void;
  onChangeRadius: (radiusKm: AoeRadiusKm) => void;
  onChangeSector: (sectorId: string) => void;
  onUseGps: () => void;
  onSendFriendRequest: (query: string) => void;
  onRespondFriendRequest: (fromUniqueId: string, accept: boolean) => void;
  onRemoveFriend: (friendUniqueId: string) => void;
  onSendPlayRequest: (targetUniqueId: string, mode: 'coop' | 'pvp', mapId: MapId) => void;
  onRespondPlayRequest: (requestId: string, accept: boolean) => void;
  onClose: () => void;
}

function getRadarDotPosition(
  player: NearbyPlayerSummary,
  radiusKm: number
): { x: number; y: number } {
  const bearingDeg = Number.isFinite(player.bearingDeg) ? player.bearingDeg : 0;
  // 0 deg = North (top), 90 deg = East (right), 180 deg = South (bottom), 270 deg = West (left)
  const rad = ((bearingDeg - 90) * Math.PI) / 180;
  const distRatio = Math.max(0.16, Math.min(0.84, player.distanceKm / Math.max(0.5, radiusKm)));
  const r = distRatio * 66;
  return {
    x: 80 + Math.cos(rad) * r,
    y: 80 + Math.sin(rad) * r,
  };
}

export const SocialRadarModal: React.FC<SocialRadarModalProps> = ({
  realm,
  selectedMap,
  lowPowerMode,
  connected,
  profile,
  social,
  socialError,
  gpsBusy,
  gpsPermission,
  gpsLiveTracking,
  initialTab = 'radar',
  onUpdateUsername,
  onToggleAoe,
  onToggleGpsOnly,
  onChangeRadius,
  onChangeSector,
  onUseGps,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
  onSendPlayRequest,
  onRespondPlayRequest,
  onClose,
}) => {
  const isCyber = realm === 'cyber';
  const [tab, setTab] = useState<SocialTab>(initialTab);
  const [usernameDraft, setUsernameDraft] = useState(profile.username);
  const [friendQuery, setFriendQuery] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setUsernameDraft(profile.username);
  }, [profile.username]);

  const totalIncomingRequests =
    social.incomingPlayRequests.length + social.incomingFriendRequests.length;

  const panelClass = isCyber ? 'cyber-panel' : 'cave-panel';
  const plateClass = isCyber ? 'cyber-plate' : 'obsidian-plate';
  const ctaClass = isCyber ? 'cyber-cta' : 'forge-cta';
  const btnClass = isCyber ? 'cyber-btn' : 'iron-btn';
  const accentText = isCyber ? 'text-cyan-300' : 'text-amber-300';
  const accentBorder = isCyber ? 'border-cyan-400/50' : 'border-amber-400/50';

  const handleCopyUniqueId = () => {
    void navigator.clipboard?.writeText(profile.uniqueId).catch(() => {});
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (usernameDraft.trim().length >= 2) {
      onUpdateUsername(usernameDraft.trim());
    }
  };

  const handleAddFriendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = friendQuery.trim();
    if (!cleaned) return;
    onSendFriendRequest(cleaned);
    setFriendQuery('');
  };

  const statusLabel = (status: string, mapId: MapId, roomCode: string | null): string => {
    const mapName = getMapDef(mapId).name;
    if (status === 'playing') return `Playing ${mapName}`;
    if (status === 'in_room') return roomCode ? `In Room ${roomCode}` : `Staging · ${mapName}`;
    if (status === 'lobby') return `In Lobby · ${mapName}`;
    return 'Offline';
  };

  return (
    <div
      data-testid="social-radar-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(4, 4, 8, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="AoE Proximity Radar and Friends Hub"
    >
      <div
        className={`${panelClass} w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-[8px] p-4 sm:p-6`}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2
              className={`font-display text-xl sm:text-2xl font-bold tracking-wider ${
                isCyber ? 'text-cyan-100' : 'text-amber-100'
              }`}
            >
              AoE Radar &amp; Friends Network
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 mt-0.5">
              Discover explorers inside your radius zone and send request-based Co-Op or PvP invites.
            </p>
          </div>
          <button
            type="button"
            data-testid="close-social-modal-btn"
            onClick={onClose}
            className={`${btnClass} px-3.5 py-2 min-h-[40px] rounded-[6px] text-stone-200 hover:text-amber-200 text-xs font-semibold cursor-pointer shrink-0`}
          >
            Close
          </button>
        </div>

        {/* Player Unique ID & Username Identity Strip */}
        <div
          className={`${plateClass} rounded-[6px] p-3 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest text-stone-400">
                Your Unique Player ID
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  data-testid="player-unique-id"
                  className={`font-mono-num text-sm sm:text-base font-bold tracking-wider ${accentText}`}
                >
                  {profile.uniqueId}
                </span>
                <button
                  type="button"
                  data-testid="copy-unique-id-btn"
                  onClick={handleCopyUniqueId}
                  className={`${btnClass} px-2 py-1 rounded-[4px] text-[10px] font-bold uppercase cursor-pointer ${accentText}`}
                >
                  {copiedId ? 'Copied!' : 'Copy ID'}
                </button>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="flex items-center gap-1.5">
            <label htmlFor="social-username-input" className="sr-only">
              Your Username
            </label>
            <input
              id="social-username-input"
              data-testid="username-input"
              type="text"
              maxLength={20}
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              placeholder="Username"
              className="w-36 sm:w-44 px-2.5 py-1.5 rounded-[5px] bg-[#07070d] border border-white/15 text-xs sm:text-sm text-stone-100 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              data-testid="save-username-btn"
              disabled={usernameDraft.trim().length < 2 || usernameDraft.trim() === profile.username}
              className={`${ctaClass} px-3 py-1.5 rounded-[5px] text-xs font-bold uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
            >
              Save
            </button>
          </form>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 mb-3">
          <button
            type="button"
            data-testid="tab-aoe-radar"
            onClick={() => setTab('radar')}
            className={`py-2 px-2 rounded-[6px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
              tab === 'radar'
                ? `${isCyber ? 'bg-cyan-950/75 text-cyan-100' : 'bg-amber-950/70 text-amber-100'} ${accentBorder}`
                : 'bg-[#0b0a11] border-white/10 text-stone-400 hover:text-stone-200'
            }`}
          >
            AoE Radar ({social.nearbyPlayers.length})
          </button>
          <button
            type="button"
            data-testid="tab-friends"
            onClick={() => setTab('friends')}
            className={`py-2 px-2 rounded-[6px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
              tab === 'friends'
                ? `${isCyber ? 'bg-cyan-950/75 text-cyan-100' : 'bg-amber-950/70 text-amber-100'} ${accentBorder}`
                : 'bg-[#0b0a11] border-white/10 text-stone-400 hover:text-stone-200'
            }`}
          >
            Friends ({social.friends.length})
          </button>
          <button
            type="button"
            data-testid="tab-requests"
            onClick={() => setTab('requests')}
            className={`py-2 px-2 rounded-[6px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
              tab === 'requests'
                ? `${isCyber ? 'bg-cyan-950/75 text-cyan-100' : 'bg-amber-950/70 text-amber-100'} ${accentBorder}`
                : 'bg-[#0b0a11] border-white/10 text-stone-400 hover:text-stone-200'
            }`}
          >
            Requests {totalIncomingRequests > 0 ? `(${totalIncomingRequests})` : ''}
          </button>
        </div>

        {socialError && (
          <div
            data-testid="social-error-banner"
            className="mb-3 px-3 py-2 rounded-[5px] bg-rose-950/75 border border-rose-500/50 text-xs text-rose-200"
          >
            {socialError}
          </div>
        )}

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto touch-pan-y pr-1 space-y-3">
          {tab === 'radar' && (
            <div className="space-y-3">
              {/* Real-Life GPS Location Access Banner */}
              <div
                data-testid="real-gps-status-card"
                data-gps-source={profile.locationSource}
                className={`${plateClass} rounded-[6px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  profile.locationSource === 'gps'
                    ? 'border-emerald-400/55'
                    : gpsPermission === 'denied'
                      ? 'border-rose-400/50'
                      : accentBorder
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        profile.locationSource === 'gps'
                          ? 'bg-emerald-400'
                          : gpsPermission === 'denied'
                            ? 'bg-rose-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-stone-100">
                      {profile.locationSource === 'gps'
                        ? gpsLiveTracking
                          ? 'Real-Life GPS Radar Active'
                          : 'Real-Life GPS Locked'
                        : gpsPermission === 'denied'
                          ? 'Location Access Blocked'
                          : 'Enable Real-Life Location Access'}
                    </span>
                    {profile.locationSource === 'gps' && profile.accuracyMeters !== null && (
                      <span className="font-mono-num text-[10px] font-bold text-emerald-300">
                        {formatAccuracyLabel(profile.accuracyMeters)}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-300 mt-0.5 pl-4">
                    {profile.locationSource === 'gps' ? (
                      <>
                        <span data-testid="gps-coords-label" className="font-mono-num text-emerald-200">
                          {formatGpsCoordinatesLabel(profile.lat, profile.lng)}
                        </span>{' '}
                        <span className="text-stone-400">
                          · Privacy-fuzzed (~110m) · Live compass tracking
                        </span>
                      </>
                    ) : gpsPermission === 'denied' ? (
                      <span>
                        Allow Location in your browser site settings, then click Retry GPS to radar real players nearby.
                      </span>
                    ) : (
                      <span>
                        Grant GPS permission to scan real-life players inside your radius zone with true compass direction.
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-4 sm:pl-0">
                  <button
                    type="button"
                    data-testid="enable-real-gps-btn"
                    disabled={gpsBusy}
                    onClick={onUseGps}
                    className={`${
                      profile.locationSource === 'gps' ? btnClass : ctaClass
                    } px-3.5 py-2 rounded-[5px] font-display text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                      profile.locationSource === 'gps' ? 'text-emerald-200 border-emerald-400/60' : ''
                    }`}
                  >
                    {gpsBusy
                      ? 'Locating GPS...'
                      : profile.locationSource === 'gps'
                        ? 'Refresh GPS'
                        : gpsPermission === 'denied'
                          ? 'Retry GPS'
                          : 'Allow Real-Life GPS'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[224px_1fr] gap-3">
                {/* Left Column: True-Compass Circular AoE Radar + Radius & Filter Controls */}
                <div className={`${plateClass} rounded-[6px] p-3 flex flex-col items-center gap-3`}>
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
                      AoE Radar
                    </span>
                    <button
                      type="button"
                      data-testid="toggle-aoe-btn"
                      onClick={() => onToggleAoe(!profile.aoeEnabled)}
                      className={`px-2.5 py-1 rounded-[4px] text-[10px] font-bold uppercase cursor-pointer border ${
                        profile.aoeEnabled
                          ? 'bg-emerald-950/75 border-emerald-400/70 text-emerald-200'
                          : 'bg-stone-900 border-stone-600 text-stone-400'
                      }`}
                    >
                      {profile.aoeEnabled ? 'Active' : 'Paused'}
                    </button>
                  </div>

                  {/* True-Compass N/E/S/W Circular AoE Proximity Radar */}
                  <div className="relative w-44 h-44">
                    <svg viewBox="0 0 160 160" className="w-full h-full" aria-hidden="true">
                      <circle
                        cx="80"
                        cy="80"
                        r="72"
                        fill="#06080f"
                        stroke={
                          profile.locationSource === 'gps'
                            ? 'rgba(52,211,153,0.55)'
                            : isCyber
                              ? 'rgba(34,211,238,0.45)'
                              : 'rgba(245,158,11,0.45)'
                        }
                        strokeWidth="1.5"
                      />
                      <circle
                        cx="80"
                        cy="80"
                        r="48"
                        fill="none"
                        stroke={
                          profile.locationSource === 'gps'
                            ? 'rgba(52,211,153,0.24)'
                            : isCyber
                              ? 'rgba(34,211,238,0.22)'
                              : 'rgba(245,158,11,0.22)'
                        }
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx="80"
                        cy="80"
                        r="24"
                        fill="none"
                        stroke={
                          profile.locationSource === 'gps'
                            ? 'rgba(52,211,153,0.18)'
                            : isCyber
                              ? 'rgba(34,211,238,0.18)'
                              : 'rgba(245,158,11,0.18)'
                        }
                      />
                      <line x1="80" y1="8" x2="80" y2="152" stroke="rgba(255,255,255,0.08)" />
                      <line x1="8" y1="80" x2="152" y2="80" stroke="rgba(255,255,255,0.08)" />

                      {/* Cardinal Compass Labels (N / E / S / W) */}
                      <text x="80" y="18" textAnchor="middle" fill="#6ee7b7" fontSize="8.5" fontWeight="700">
                        N
                      </text>
                      <text x="145" y="83" textAnchor="middle" fill="#9ca3af" fontSize="8" fontWeight="700">
                        E
                      </text>
                      <text x="80" y="148" textAnchor="middle" fill="#9ca3af" fontSize="8" fontWeight="700">
                        S
                      </text>
                      <text x="15" y="83" textAnchor="middle" fill="#9ca3af" fontSize="8" fontWeight="700">
                        W
                      </text>

                      {/* Sweeping Radar Arm */}
                      {profile.aoeEnabled && !lowPowerMode && (
                        <g
                          style={{
                            transformOrigin: '80px 80px',
                            animation: 'spin 4.5s linear infinite',
                          }}
                        >
                          <path
                            d="M80 80 L80 10 A70 70 0 0 1 130 30 Z"
                            fill={
                              profile.locationSource === 'gps'
                                ? 'rgba(52,211,153,0.18)'
                                : isCyber
                                  ? 'rgba(34,211,238,0.16)'
                                  : 'rgba(251,191,36,0.16)'
                            }
                          />
                          <line
                            x1="80"
                            y1="80"
                            x2="80"
                            y2="10"
                            stroke={
                              profile.locationSource === 'gps'
                                ? '#34d399'
                                : isCyber
                                  ? '#22d3ee'
                                  : '#fbbf24'
                            }
                            strokeWidth="1.6"
                          />
                        </g>
                      )}

                      {/* Self Center Marker */}
                      <circle
                        cx="80"
                        cy="80"
                        r="4.5"
                        fill={
                          profile.locationSource === 'gps'
                            ? '#34d399'
                            : isCyber
                              ? '#22d3ee'
                              : '#fbbf24'
                        }
                        stroke="#ffffff"
                        strokeWidth="1.2"
                      />

                      {/* Nearby Real Players Plotted at True Compass Bearing */}
                      {profile.aoeEnabled &&
                        social.nearbyPlayers.map((p) => {
                          const pos = getRadarDotPosition(p, profile.radiusKm);
                          const isGps = p.locationSource === 'gps';
                          return (
                            <g key={p.uniqueId} data-testid={`radar-blip-${p.uniqueId}`}>
                              <circle
                                cx={pos.x}
                                cy={pos.y}
                                r="6.5"
                                fill={
                                  isGps
                                    ? 'rgba(52,211,153,0.32)'
                                    : p.status === 'playing'
                                      ? 'rgba(251,191,36,0.28)'
                                      : 'rgba(56,189,248,0.28)'
                                }
                              />
                              <circle
                                cx={pos.x}
                                cy={pos.y}
                                r="3.4"
                                fill={
                                  isGps
                                    ? '#34d399'
                                    : p.status === 'playing'
                                      ? '#fbbf24'
                                      : '#38bdf8'
                                }
                                stroke="#05050a"
                                strokeWidth="1"
                              />
                            </g>
                          );
                        })}
                    </svg>
                    <div className="absolute bottom-0.5 right-1 font-mono-num text-[10px] font-bold text-stone-300">
                      {profile.radiusKm} km
                    </div>
                  </div>

                  {/* Radius Buttons */}
                  <div className="w-full">
                    <div className="text-[10px] uppercase tracking-widest text-stone-400 mb-1.5">
                      Scan Radius Zone
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {AOE_RADIUS_OPTIONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          data-testid={`aoe-radius-${r}`}
                          onClick={() => onChangeRadius(r)}
                          className={`py-1.5 rounded-[4px] font-mono-num text-[11px] font-bold border cursor-pointer ${
                            profile.radiusKm === r
                              ? `${isCyber ? 'bg-cyan-900/70 border-cyan-300 text-cyan-100' : 'bg-amber-900/70 border-amber-300 text-amber-100'}`
                              : 'bg-[#090910] border-white/10 text-stone-400 hover:text-stone-200'
                          }`}
                        >
                          {r}km
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Filter: Real-Life GPS Players Only */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={profile.gpsOnly}
                    data-testid="gps-only-toggle"
                    onClick={() => onToggleGpsOnly(!profile.gpsOnly)}
                    className={`w-full px-2.5 py-1.5 rounded-[5px] border flex items-center justify-between gap-2 text-[11px] font-semibold cursor-pointer ${
                      profile.gpsOnly
                        ? 'bg-emerald-950/60 border-emerald-400/65 text-emerald-200'
                        : 'bg-[#080810] border-white/12 text-stone-300 hover:border-white/25'
                    }`}
                  >
                    <span>Real-Life GPS Only</span>
                    <span className="font-mono-num text-[10px] font-bold uppercase">
                      {profile.gpsOnly ? 'On' : 'Off'}
                    </span>
                  </button>

                  {/* Optional Virtual Beacon Fallback (for desktop devices without GPS) */}
                  <div className="w-full space-y-1 pt-1 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-widest text-stone-400">
                        Virtual Beacon Fallback
                      </span>
                      {profile.locationSource === 'gps' && (
                        <span className="text-[10px] font-bold text-emerald-300">GPS Primary</span>
                      )}
                    </div>
                    <select
                      aria-label="Virtual Beacon Fallback Sector"
                      data-testid="aoe-sector-select"
                      value={profile.sectorId}
                      onChange={(e) => onChangeSector(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-[5px] bg-[#080810] border border-white/15 text-xs text-stone-200"
                    >
                      {BEACON_SECTORS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Right Column: Live Players Inside Your AoE Radius */}
                <div className={`${plateClass} rounded-[6px] p-3 flex flex-col gap-2.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-display text-xs sm:text-sm font-bold uppercase tracking-wider ${accentText}`}
                    >
                      Players Within {profile.radiusKm} km
                    </span>
                    <span className="text-[11px] text-stone-400">
                      {connected ? 'Live Updates' : 'Connecting...'}
                    </span>
                  </div>

                  {!profile.aoeEnabled ? (
                    <div className="py-10 text-center text-xs text-stone-400">
                      AoE Proximity Radar is paused. Turn it Active to discover nearby players and get zone updates.
                    </div>
                  ) : social.nearbyPlayers.length === 0 ? (
                    <div
                      data-testid="aoe-empty-state"
                      className="py-8 px-4 text-center rounded-[6px] bg-black/35 border border-white/10"
                    >
                      <div className="font-display text-sm font-bold text-stone-200">
                        No {profile.gpsOnly ? 'Real-Life GPS ' : ''}Players in {profile.radiusKm} km Zone Yet
                      </div>
                      <p className="text-xs text-stone-400 mt-1">
                        {profile.locationSource === 'gps'
                          ? 'Your real-life GPS radar is scanning live. When another player enters this radius zone, they appear here with distance and compass direction.'
                          : 'Enable Real-Life GPS above to radar real players near your physical location, or wait for players in your beacon zone.'}
                      </p>
                    </div>
                  ) : (
                    <div data-testid="aoe-nearby-list" className="space-y-2">
                      {social.nearbyPlayers.map((p) => {
                        const compass = bearingToCompassDirection(p.bearingDeg ?? 0);
                        const isLiveGps = p.locationSource === 'gps';
                        return (
                          <div
                            key={p.uniqueId}
                            data-testid={`nearby-player-${p.uniqueId}`}
                            data-location-source={p.locationSource}
                            className="rounded-[6px] p-2.5 bg-black/50 border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    p.status === 'playing' ? 'bg-emerald-400' : 'bg-sky-400'
                                  }`}
                                />
                                <span className="text-sm font-bold text-stone-100 truncate">
                                  {p.username}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-[3px] text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                                    isLiveGps
                                      ? 'bg-emerald-950/90 border border-emerald-400/60 text-emerald-300'
                                      : 'bg-stone-900 border border-white/15 text-stone-400'
                                  }`}
                                >
                                  {isLiveGps ? 'Live GPS' : 'Beacon'}
                                </span>
                                <span className="font-mono-num text-[10px] text-stone-400 shrink-0">
                                  {p.uniqueId}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-300 mt-0.5 pl-3.5">
                                <span className="font-mono-num text-emerald-300 font-bold">
                                  {formatDistanceLabel(p.distanceKm)} {compass}
                                </span>
                                <span className="text-stone-500">·</span>
                                <span>{statusLabel(p.status, p.mapId, p.roomCode)}</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-testid={`request-coop-${p.uniqueId}`}
                                onClick={() => onSendPlayRequest(p.uniqueId, 'coop', selectedMap)}
                                className="px-2.5 py-1.5 rounded-[5px] bg-sky-900/80 hover:bg-sky-800 border border-sky-400/70 text-[11px] font-bold text-sky-100 cursor-pointer"
                              >
                                Req Co-Op
                              </button>
                              <button
                                type="button"
                                data-testid={`request-pvp-${p.uniqueId}`}
                                onClick={() => onSendPlayRequest(p.uniqueId, 'pvp', selectedMap)}
                                className="px-2.5 py-1.5 rounded-[5px] bg-rose-900/80 hover:bg-rose-800 border border-rose-400/70 text-[11px] font-bold text-rose-100 cursor-pointer"
                              >
                                Req PvP
                              </button>
                              {!p.isFriend && (
                                <button
                                  type="button"
                                  data-testid={`add-nearby-friend-${p.uniqueId}`}
                                  onClick={() => onSendFriendRequest(p.uniqueId)}
                                  className={`${btnClass} px-2.5 py-1.5 rounded-[5px] text-[11px] font-bold ${accentText} cursor-pointer`}
                                >
                                  + Friend
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'friends' && (
            <div className="space-y-3">
              {/* Add Friend by Username, Unique Player ID, OR Game Code */}
              <form
                onSubmit={handleAddFriendSubmit}
                className={`${plateClass} rounded-[6px] p-3.5 space-y-2`}
              >
                <div className={`font-display text-xs sm:text-sm font-bold uppercase tracking-wider ${accentText}`}>
                  Add Friend by Username, Unique ID, or Game Code
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    data-testid="add-friend-input"
                    type="text"
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="Username, HF-XXXX-XXXX, or 6-char Game Code..."
                    className="flex-1 px-3 py-2 rounded-[5px] bg-[#07070d] border border-white/15 text-xs sm:text-sm text-stone-100 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    data-testid="add-friend-submit"
                    disabled={friendQuery.trim().length < 2}
                    className={`${ctaClass} px-4 py-2 rounded-[5px] font-display text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0`}
                  >
                    Send Friend Request
                  </button>
                </div>
              </form>

              {/* Friends List */}
              <div className={`${plateClass} rounded-[6px] p-3.5 space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <span className={`font-display text-xs sm:text-sm font-bold uppercase tracking-wider ${accentText}`}>
                    Your Friends List ({social.friends.length})
                  </span>
                  <span className="text-[11px] text-stone-400">Request-Based Play</span>
                </div>

                {social.friends.length === 0 ? (
                  <div className="py-6 text-center text-xs text-stone-400">
                    No friends added yet. Share your Unique ID ({profile.uniqueId}) or search a friend&apos;s username or Game Code above.
                  </div>
                ) : (
                  <div data-testid="friends-list" className="space-y-2">
                    {social.friends.map((f) => (
                      <div
                        key={f.uniqueId}
                        data-testid={`friend-row-${f.uniqueId}`}
                        className="rounded-[6px] p-2.5 bg-black/50 border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                f.online ? 'bg-emerald-400' : 'bg-stone-600'
                              }`}
                            />
                            <span className="text-sm font-bold text-stone-100 truncate">
                              {f.username}
                            </span>
                            <span className="font-mono-num text-[10px] text-stone-400 shrink-0">
                              {f.uniqueId}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-300 mt-0.5 pl-4">
                            <span>{statusLabel(f.status, f.mapId, f.roomCode)}</span>
                            {f.distanceKm !== null && (
                              <>
                                <span className="text-stone-500">·</span>
                                <span className="font-mono-num text-emerald-300">
                                  {formatDistanceLabel(f.distanceKm)} away
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!f.online}
                            data-testid={`friend-req-coop-${f.uniqueId}`}
                            onClick={() => onSendPlayRequest(f.uniqueId, 'coop', selectedMap)}
                            className="px-2.5 py-1.5 rounded-[5px] bg-sky-900/80 hover:bg-sky-800 border border-sky-400/70 text-[11px] font-bold text-sky-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Req Co-Op
                          </button>
                          <button
                            type="button"
                            disabled={!f.online}
                            data-testid={`friend-req-pvp-${f.uniqueId}`}
                            onClick={() => onSendPlayRequest(f.uniqueId, 'pvp', selectedMap)}
                            className="px-2.5 py-1.5 rounded-[5px] bg-rose-900/80 hover:bg-rose-800 border border-rose-400/70 text-[11px] font-bold text-rose-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Req PvP
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFriend(f.uniqueId)}
                            className="px-2 py-1.5 rounded-[5px] bg-stone-900/90 hover:text-rose-300 border border-white/10 text-[11px] text-stone-400 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'requests' && (
            <div className="space-y-3">
              {/* Incoming Play Requests */}
              <div className={`${plateClass} rounded-[6px] p-3.5 space-y-2`}>
                <div className={`font-display text-xs sm:text-sm font-bold uppercase tracking-wider ${accentText}`}>
                  Incoming Play Requests ({social.incomingPlayRequests.length})
                </div>
                {social.incomingPlayRequests.length === 0 ? (
                  <div className="text-xs text-stone-400 py-2">No pending match requests.</div>
                ) : (
                  <div data-testid="incoming-play-requests" className="space-y-2">
                    {social.incomingPlayRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-[6px] p-2.5 bg-black/55 border border-emerald-400/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-bold text-stone-100">
                            {req.fromUsername}{' '}
                            <span className="font-mono-num text-[11px] text-stone-400">
                              ({req.fromUniqueId})
                            </span>
                          </div>
                          <div className="text-xs text-stone-300">
                            Wants to play{' '}
                            <span className={req.mode === 'pvp' ? 'text-rose-300 font-bold' : 'text-sky-300 font-bold'}>
                              {req.mode === 'pvp' ? 'PvP Duel' : 'Co-Op'}
                            </span>{' '}
                            on {getMapDef(req.mapId).name}
                            {req.distanceKm !== null ? ` · ${formatDistanceLabel(req.distanceKm)} away` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`modal-accept-play-${req.id}`}
                            onClick={() => onRespondPlayRequest(req.id, true)}
                            className={`${ctaClass} px-3 py-1.5 rounded-[5px] text-xs font-bold uppercase cursor-pointer`}
                          >
                            Accept &amp; Play
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondPlayRequest(req.id, false)}
                            className={`${btnClass} px-3 py-1.5 rounded-[5px] text-xs font-semibold text-stone-300 hover:text-rose-300 cursor-pointer`}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Incoming Friend Requests */}
              <div className={`${plateClass} rounded-[6px] p-3.5 space-y-2`}>
                <div className={`font-display text-xs sm:text-sm font-bold uppercase tracking-wider ${accentText}`}>
                  Incoming Friend Requests ({social.incomingFriendRequests.length})
                </div>
                {social.incomingFriendRequests.length === 0 ? (
                  <div className="text-xs text-stone-400 py-2">No incoming friend requests.</div>
                ) : (
                  <div data-testid="incoming-friend-requests" className="space-y-2">
                    {social.incomingFriendRequests.map((req) => (
                      <div
                        key={req.fromUniqueId}
                        className="rounded-[6px] p-2.5 bg-black/55 border border-amber-400/40 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-bold text-stone-100">{req.fromUsername}</div>
                          <div className="font-mono-num text-[11px] text-stone-400">
                            {req.fromUniqueId}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`accept-friend-${req.fromUniqueId}`}
                            onClick={() => onRespondFriendRequest(req.fromUniqueId, true)}
                            className={`${ctaClass} px-3 py-1.5 rounded-[5px] text-xs font-bold uppercase cursor-pointer`}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondFriendRequest(req.fromUniqueId, false)}
                            className={`${btnClass} px-3 py-1.5 rounded-[5px] text-xs font-semibold text-stone-300 hover:text-rose-300 cursor-pointer`}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Outgoing Pending Requests */}
              {(social.outgoingPlayRequests.length > 0 || social.outgoingFriendRequests.length > 0) && (
                <div className={`${plateClass} rounded-[6px] p-3.5 space-y-1.5`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    Sent Pending Requests
                  </div>
                  {social.outgoingPlayRequests.map((r) => (
                    <div key={r.id} className="text-xs text-stone-300">
                      Play Request ({r.mode.toUpperCase()}) sent to{' '}
                      <span className="font-bold text-stone-100">{r.toUsername}</span> ({r.toUniqueId})
                    </div>
                  ))}
                  {social.outgoingFriendRequests.map((r) => (
                    <div key={r.toUniqueId} className="text-xs text-stone-300">
                      Friend Request sent to{' '}
                      <span className="font-bold text-stone-100">{r.toUsername}</span> ({r.toUniqueId})
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
