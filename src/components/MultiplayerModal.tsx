import React, { useEffect, useState } from 'react';
import { ALL_MAPS, getMapDef, getOutfitDef, getWeaponDef } from '../game/catalog';
import type { MapId, MultiplayerRoomState } from '../game/types';

interface OpenRoomSummary {
  code: string;
  mode: 'coop' | 'pvp';
  mapId: MapId;
  players: number;
  maxPlayers: number;
  hostName: string;
}

interface MultiplayerModalProps {
  defaultMode: 'coop' | 'pvp';
  defaultMap: MapId;
  defaultPlayerName: string;
  room: MultiplayerRoomState | null;
  selfId: string;
  connected: boolean;
  errorMsg: string | null;
  initialJoinCode?: string;
  onCreateRoom: (mode: 'coop' | 'pvp', mapId: MapId, playerName: string) => void;
  onJoinRoom: (code: string, playerName: string) => void;
  onUpdateConfig: (mode: 'coop' | 'pvp', mapId: MapId) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  defaultMode,
  defaultMap,
  defaultPlayerName,
  room,
  selfId,
  connected,
  errorMsg,
  initialJoinCode = '',
  onCreateRoom,
  onJoinRoom,
  onUpdateConfig,
  onStartMatch,
  onLeaveRoom,
  onClose,
}) => {
  const [playerName, setPlayerName] = useState(defaultPlayerName || 'Lantern Knight');
  const [mode, setMode] = useState<'coop' | 'pvp'>(defaultMode);
  const [mapId, setMapId] = useState<MapId>(defaultMap);
  const [joinCode, setJoinCode] = useState(initialJoinCode.toUpperCase());
  const [copied, setCopied] = useState(false);
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    setMapId(defaultMap);
  }, [defaultMap]);

  useEffect(() => {
    if (defaultPlayerName && playerName === 'Lantern Knight') {
      setPlayerName(defaultPlayerName);
    }
  }, [defaultPlayerName, playerName]);

  useEffect(() => {
    if (room) return;
    let active = true;
    const fetchRooms = async () => {
      try {
        const res = await fetch('/api/rooms');
        if (!res.ok) return;
        const data = (await res.json()) as { rooms?: OpenRoomSummary[] };
        if (active && Array.isArray(data.rooms)) {
          setOpenRooms(data.rooms);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    void fetchRooms();
    const timer = window.setInterval(fetchRooms, 3500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [room]);

  const isHost = Boolean(room && room.hostId === selfId);

  const handleCopyInvite = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    void navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(4, 4, 8, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Multiplayer Co-Op and PvP Lobby"
    >
      <div className="cave-panel w-full max-w-2xl max-h-[92dvh] overflow-y-auto touch-pan-y rounded-[8px] p-5 sm:p-6">
        <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-amber-400/45" aria-hidden="true" />
        <span className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-amber-400/45" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-amber-400/45" aria-hidden="true" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-amber-400/45" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wider text-amber-100">
              {room ? `Multiplayer Room · ${room.code}` : 'Friends Multiplayer Lobby'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-400 mt-0.5">
              Play Co-Op together in one cavern or clash in the compact PvP Duel Pit (First to 5 KOs).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (room) onLeaveRoom();
              onClose();
            }}
            className="iron-btn px-3.5 py-2 min-h-[40px] rounded-[6px] text-stone-200 hover:text-amber-200 text-xs font-semibold cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>

        <div className="brass-divider mb-4" aria-hidden="true" />

        {errorMsg && (
          <div className="mb-4 px-3.5 py-2.5 rounded-[6px] bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {!room ? (
          <div className="space-y-5">
            {/* Display Name Input */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-widest text-amber-200/85 mb-1.5">
                Your Explorer Name
              </label>
              <input
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter display name"
                className="w-full px-3.5 py-2.5 rounded-[6px] bg-[#08070d] border border-amber-200/20 text-sm text-stone-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Create Room Panel */}
            <div className="rounded-[6px] bg-[#0b0a10] border border-amber-200/18 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold tracking-wider text-amber-100 uppercase">
                  Create Private Room
                </span>
                <span className="text-[11px] text-stone-400">Up to 4 Friends</span>
              </div>

              {/* Co-Op vs PvP Selector */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('coop')}
                  className={`p-3 rounded-[6px] text-left border cursor-pointer transition-colors ${
                    mode === 'coop'
                      ? 'bg-sky-950/55 border-sky-400/70 text-sky-100'
                      : 'bg-[#121119] border-amber-200/12 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <div className="font-display text-xs sm:text-sm font-bold tracking-wide">
                    Co-Op Cavern
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Explore &amp; slay together on one map
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('pvp')}
                  className={`p-3 rounded-[6px] text-left border cursor-pointer transition-colors ${
                    mode === 'pvp'
                      ? 'bg-rose-950/55 border-rose-400/75 text-rose-100'
                      : 'bg-[#121119] border-amber-200/12 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <div className="font-display text-xs sm:text-sm font-bold tracking-wide">
                    PvP Duel Arena
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Compact 18×14 pit · Rival Compass · First to 5
                  </div>
                </button>
              </div>

              {/* Map Biome Choice */}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-stone-400 mb-2">
                  Arena Theme
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_MAPS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMapId(m.id)}
                      className={`px-2.5 py-2 rounded-[5px] text-left border cursor-pointer transition-colors ${
                        mapId === m.id
                          ? 'bg-[#1b1724] border-amber-400/80 text-amber-100'
                          : 'bg-[#111017] border-amber-200/12 text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{m.name}</div>
                      <div className="text-[10px]" style={{ color: m.accentHex }}>
                        {m.difficultyLabel}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="mp-create-room-btn"
                onClick={() => onCreateRoom(mode, mapId, playerName.trim() || 'Lantern Knight')}
                className="forge-cta w-full py-3 rounded-[6px] font-display font-bold text-sm tracking-wider uppercase cursor-pointer"
              >
                Create {mode === 'pvp' ? 'PvP Duel' : 'Co-Op'} Room
              </button>
            </div>

            {/* Join Room by Code */}
            <div className="rounded-[6px] bg-[#0b0a10] border border-amber-200/18 p-4 space-y-3">
              <div className="font-display text-sm font-bold tracking-wider text-amber-100 uppercase">
                Join Friend&apos;s Room
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="6-CHAR CODE"
                  className="flex-1 px-3.5 py-2.5 rounded-[6px] bg-[#08070d] border border-amber-200/20 font-mono-num text-sm tracking-[0.2em] uppercase text-amber-200 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  disabled={joinCode.length < 4}
                  onClick={() => onJoinRoom(joinCode, playerName.trim() || 'Lantern Knight')}
                  className="iron-btn px-5 py-2.5 rounded-[6px] text-amber-200 font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  Join Room
                </button>
              </div>

              {openRooms.length > 0 && (
                <div className="pt-2">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-2">
                    Open Rooms Waiting
                  </div>
                  <div className="space-y-1.5">
                    {openRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-[5px] bg-[#12101a] border border-amber-200/12"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-stone-100 truncate">
                            {r.hostName}&apos;s {r.mode === 'pvp' ? 'PvP Arena' : 'Co-Op Cavern'}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            {getMapDef(r.mapId).name} · {r.players}/{r.maxPlayers} Players · Code{' '}
                            <span className="font-mono-num text-amber-300">{r.code}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinRoom(r.code, playerName.trim() || 'Lantern Knight')}
                          className="iron-btn px-3 py-1.5 rounded-[4px] text-xs font-bold text-amber-200 cursor-pointer shrink-0"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Active Room Staging Lobby */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[6px] bg-[#0b0a10] border border-amber-400/35">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
                  Share Room Code With Friends
                </div>
                <div
                  data-testid="mp-room-code"
                  className="font-mono-num text-2xl sm:text-3xl font-extrabold tracking-[0.22em] text-amber-300 mt-0.5"
                >
                  {room.code}
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyInvite}
                className="iron-btn px-4 py-2.5 rounded-[6px] text-xs font-bold text-amber-200 cursor-pointer"
              >
                {copied ? 'Invite Link Copied!' : 'Copy Invite Link'}
              </button>
            </div>

            {/* Host Mode / Map Controls */}
            {isHost && (
              <div className="flex flex-wrap items-center gap-2 p-3 rounded-[6px] bg-[#0b0a10] border border-amber-200/14">
                <button
                  type="button"
                  onClick={() => onUpdateConfig('coop', room.mapId)}
                  className={`px-3 py-1.5 rounded-[5px] text-xs font-bold cursor-pointer ${
                    room.mode === 'coop'
                      ? 'bg-sky-600 text-white'
                      : 'bg-[#16141f] text-stone-400'
                  }`}
                >
                  Co-Op Together
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig('pvp', room.mapId)}
                  className={`px-3 py-1.5 rounded-[5px] text-xs font-bold cursor-pointer ${
                    room.mode === 'pvp'
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#16141f] text-stone-400'
                  }`}
                >
                  PvP Duel (Compact Pit)
                </button>
                <select
                  value={room.mapId}
                  onChange={(e) => onUpdateConfig(room.mode, e.target.value as MapId)}
                  aria-label="Room Map Theme"
                  className="ml-auto px-3 py-1.5 rounded-[5px] bg-[#14121d] border border-amber-200/20 text-xs text-amber-100"
                >
                  {ALL_MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.difficultyLabel})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Player Roster */}
            <div className="rounded-[6px] bg-[#0b0a10] border border-amber-200/15 p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="font-display text-xs font-bold uppercase tracking-widest text-amber-200">
                  Party Roster ({room.players.length}/4)
                </span>
                <span className="text-xs text-stone-400">
                  {room.mode === 'pvp' ? 'Compact 18×14 PvP Arena' : getMapDef(room.mapId).name}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {room.players.map((pl) => {
                  const isMe = pl.id === selfId;
                  const weapon = getWeaponDef(pl.weaponId as Parameters<typeof getWeaponDef>[0]);
                  const outfit = getOutfitDef(pl.outfitId as Parameters<typeof getOutfitDef>[0]);
                  return (
                    <div
                      key={pl.id}
                      className={`px-3.5 py-2.5 rounded-[6px] border flex items-center justify-between gap-2 ${
                        isMe
                          ? 'bg-[#181523] border-amber-400/55'
                          : 'bg-[#111018] border-amber-200/12'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-stone-100 truncate">
                          {pl.name} {isMe ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-stone-400 truncate">
                          {weapon.name} · {outfit.name}
                        </div>
                      </div>
                      {pl.id === room.hostId && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
                          Host
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Launch Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="iron-btn px-4 py-2.5 rounded-[6px] text-xs font-bold text-stone-300 hover:text-rose-300 cursor-pointer"
              >
                Leave Room
              </button>

              {isHost ? (
                <button
                  type="button"
                  data-testid="mp-start-match-btn"
                  disabled={!connected}
                  onClick={onStartMatch}
                  className="forge-cta px-6 py-3 rounded-[6px] font-display font-bold text-sm tracking-wider uppercase cursor-pointer"
                >
                  {room.mode === 'pvp'
                    ? 'Launch PvP Duel Arena'
                    : 'Launch Co-Op Expedition'}
                </button>
              ) : (
                <div className="text-xs text-amber-200/90 font-semibold">
                  Waiting for host to launch match...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
