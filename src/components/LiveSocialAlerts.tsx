import React from 'react';
import { getMapDef } from '../game/catalog';
import type { AoeAlertEvent } from '../game/multiplayer';
import { bearingToCompassDirection, formatDistanceLabel } from '../game/social';
import type {
  FriendRequestSummary,
  GameRealm,
  MapId,
  PlayRequestSummary,
} from '../game/types';

interface LiveSocialAlertsProps {
  realm: GameRealm;
  selectedMap: MapId;
  incomingPlayRequests: PlayRequestSummary[];
  incomingFriendRequests: FriendRequestSummary[];
  aoeAlert: AoeAlertEvent | null;
  onRespondPlayRequest: (requestId: string, accept: boolean) => void;
  onRespondFriendRequest: (fromUniqueId: string, accept: boolean) => void;
  onSendPlayRequest: (targetUniqueId: string, mode: 'coop' | 'pvp', mapId: MapId) => void;
  onDismissAoeAlert: () => void;
}

export const LiveSocialAlerts: React.FC<LiveSocialAlertsProps> = ({
  realm,
  selectedMap,
  incomingPlayRequests,
  incomingFriendRequests,
  aoeAlert,
  onRespondPlayRequest,
  onRespondFriendRequest,
  onSendPlayRequest,
  onDismissAoeAlert,
}) => {
  const isCyber = realm === 'cyber';
  const plateClass = isCyber ? 'cyber-plate' : 'obsidian-plate';
  const ctaClass = isCyber ? 'cyber-cta' : 'forge-cta';
  const btnClass = isCyber ? 'cyber-btn' : 'iron-btn';

  const latestPlayReq = incomingPlayRequests[0] ?? null;
  const latestFriendReq = incomingFriendRequests[0] ?? null;

  if (!latestPlayReq && !latestFriendReq && !aoeAlert) {
    return null;
  }

  return (
    <div className="fixed top-[88px] sm:top-[86px] right-3 sm:right-5 z-50 flex flex-col gap-2 w-[min(92vw,340px)] pointer-events-none">
      {/* 1. Incoming Play Request (Strictly Request-Based Matchmaking) */}
      {latestPlayReq && (
        <div
          data-testid="incoming-play-request-banner"
          className={`pointer-events-auto animate-combo-pop ${plateClass} rounded-[8px] p-3 border-emerald-400/80`}
          style={{ boxShadow: '0 10px 30px rgba(0, 0, 0, 0.85), 0 0 18px rgba(16, 185, 129, 0.25)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-emerald-300">
              Incoming Play Request
            </span>
            <span className="font-mono-num text-[10px] text-stone-400">
              {latestPlayReq.fromUniqueId}
            </span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-stone-100 leading-snug">
            {latestPlayReq.fromUsername} wants to play{' '}
            <span className={latestPlayReq.mode === 'pvp' ? 'text-rose-300' : 'text-sky-300'}>
              {latestPlayReq.mode === 'pvp' ? 'PvP Duel' : 'Co-Op'}
            </span>
          </div>
          <div className="text-[11px] text-stone-300 mt-0.5">
            {getMapDef(latestPlayReq.mapId).name}
            {latestPlayReq.distanceKm !== null
              ? ` · ${formatDistanceLabel(latestPlayReq.distanceKm)} away`
              : ''}
          </div>
          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              data-testid="accept-play-request-btn"
              onClick={() => onRespondPlayRequest(latestPlayReq.id, true)}
              className={`${ctaClass} flex-1 py-1.5 rounded-[5px] font-display text-xs font-bold uppercase cursor-pointer`}
            >
              Accept &amp; Play
            </button>
            <button
              type="button"
              data-testid="decline-play-request-btn"
              onClick={() => onRespondPlayRequest(latestPlayReq.id, false)}
              className={`${btnClass} px-3 py-1.5 rounded-[5px] text-xs font-semibold text-stone-300 hover:text-rose-300 cursor-pointer`}
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* 2. Incoming Friend Request */}
      {latestFriendReq && !latestPlayReq && (
        <div
          data-testid="incoming-friend-request-banner"
          className={`pointer-events-auto animate-combo-pop ${plateClass} rounded-[8px] p-3 border-amber-400/75`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-amber-300">
              Friend Request
            </span>
            <span className="font-mono-num text-[10px] text-stone-400">
              {latestFriendReq.fromUniqueId}
            </span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-stone-100">
            {latestFriendReq.fromUsername} wants to add you as a friend
          </div>
          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              data-testid="banner-accept-friend-btn"
              onClick={() => onRespondFriendRequest(latestFriendReq.fromUniqueId, true)}
              className={`${ctaClass} flex-1 py-1.5 rounded-[5px] font-display text-xs font-bold uppercase cursor-pointer`}
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => onRespondFriendRequest(latestFriendReq.fromUniqueId, false)}
              className={`${btnClass} px-3 py-1.5 rounded-[5px] text-xs font-semibold text-stone-300 hover:text-rose-300 cursor-pointer`}
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* 3. Real-Time AoE Zone Proximity Update Alert */}
      {aoeAlert && (
        <div
          data-testid="aoe-live-alert-banner"
          className={`pointer-events-auto animate-combo-pop ${plateClass} rounded-[8px] p-3 ${
            isCyber ? 'border-cyan-400/75' : 'border-sky-400/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span
              className={`font-display text-[11px] font-bold uppercase tracking-[0.14em] ${
                aoeAlert.player.locationSource === 'gps' ? 'text-emerald-300' : 'text-sky-300'
              }`}
            >
              {aoeAlert.player.locationSource === 'gps' ? 'Live GPS Radar' : 'AoE Zone Update'} ·{' '}
              {formatDistanceLabel(aoeAlert.player.distanceKm)}{' '}
              {bearingToCompassDirection(aoeAlert.player.bearingDeg ?? 0)}
            </span>
            <button
              type="button"
              aria-label="Dismiss AoE alert"
              onClick={onDismissAoeAlert}
              className="text-xs text-stone-400 hover:text-stone-100 cursor-pointer"
            >
              ×
            </button>
          </div>
          <div className="text-xs font-bold text-stone-100">
            {aoeAlert.player.username}{' '}
            <span className="font-normal text-stone-300">
              {aoeAlert.player.status === 'playing'
                ? `is playing ${getMapDef(aoeAlert.player.mapId).name}`
                : 'entered your AoE radius zone'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 mt-2">
            <button
              type="button"
              onClick={() => {
                onSendPlayRequest(aoeAlert.player.uniqueId, 'coop', selectedMap);
                onDismissAoeAlert();
              }}
              className="flex-1 py-1.5 rounded-[5px] bg-sky-900/85 hover:bg-sky-800 border border-sky-400/70 text-[11px] font-bold text-sky-100 cursor-pointer"
            >
              Request Co-Op
            </button>
            <button
              type="button"
              onClick={() => {
                onSendPlayRequest(aoeAlert.player.uniqueId, 'pvp', selectedMap);
                onDismissAoeAlert();
              }}
              className="flex-1 py-1.5 rounded-[5px] bg-rose-900/85 hover:bg-rose-800 border border-rose-400/70 text-[11px] font-bold text-rose-100 cursor-pointer"
            >
              Request PvP
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
