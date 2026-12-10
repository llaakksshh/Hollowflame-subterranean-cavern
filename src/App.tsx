import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import { ControlsModal } from './components/ControlsModal';
import { GameHud } from './components/GameHud';
import { LiveSocialAlerts } from './components/LiveSocialAlerts';
import { MultiplayerModal } from './components/MultiplayerModal';
import { MusicModal } from './components/MusicModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ShopModal } from './components/ShopModal';
import { SocialRadarModal } from './components/SocialRadarModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay, type AuthUserSummary } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import {
  loadCloudProgress,
  saveCloudProgress,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
} from './firebase';
import { getWeaponDef } from './game/catalog';
import { CavernGameEngine, type RunProgressDelta } from './game/engine';
import {
  DEFAULT_BOUNTIES,
  MultiplayerClient,
  type AoeAlertEvent,
} from './game/multiplayer';
import {
  DEFAULT_MUSIC_SETTINGS,
  formatTrackTitle,
  sanitizeMusicSettings,
  validateAudioFile,
  type CustomTrackMeta,
  type MusicSettings,
} from './game/musicLogic';
import {
  BackgroundMusicEngine,
  type MusicPlaybackSnapshot,
} from './game/musicPlayer';
import {
  deleteCustomTrack,
  listCustomTracks,
  saveCustomTrack,
} from './game/musicStore';
import { detectLowEndDevice, detectMobilePlatform } from './game/platform';
import {
  createEmptyPotionBuffs,
  DEFAULT_TOUCH_SETTINGS,
  getDailyRewardCoins,
  getTodayDateKey,
  PLAYER_MAX_FUEL,
  PLAYER_MAX_HP,
  sanitizeTouchSettings,
} from './game/rules';
import {
  BEACON_SECTORS,
  createDefaultSocialProfile,
  fuzzGeoCoordinate,
  getBeaconCoordinatesForPlayer,
  isValidUniquePlayerId,
  sanitizeRadiusKm,
  sanitizeUsername,
  type AoeRadiusKm,
} from './game/social';
import type {
  BountyQuest,
  GameMode,
  GamePhase,
  GpsPermissionState,
  HudSnapshot,
  MapId,
  MultiplayerRoomState,
  OutfitId,
  PlayerInventory,
  PlayerSocialProfile,
  SocialStateSnapshot,
  TouchControlSettings,
  WeaponId,
} from './game/types';
import type { User } from 'firebase/auth';

const STORAGE_CONTROLS_KEY = 'hollowflame_controls_v1';
const STORAGE_BOUNTIES_KEY = 'hollowflame_bounties_v1';
const STORAGE_SOCIAL_KEY = 'hollowflame_social_profile_v1';
const STORAGE_MUSIC_KEY = 'hollowflame_music_v1';

function loadMusicSettings(): MusicSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_MUSIC_KEY);
    if (!raw) return { ...DEFAULT_MUSIC_SETTINGS };
    return sanitizeMusicSettings(JSON.parse(raw) as Partial<MusicSettings>);
  } catch {
    return { ...DEFAULT_MUSIC_SETTINGS };
  }
}

function saveMusicSettings(settings: MusicSettings): void {
  try {
    window.localStorage.setItem(STORAGE_MUSIC_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

const EMPTY_SOCIAL_STATE: SocialStateSnapshot = {
  nearbyPlayers: [],
  friends: [],
  incomingFriendRequests: [],
  outgoingFriendRequests: [],
  incomingPlayRequests: [],
  outgoingPlayRequests: [],
};

function loadSocialProfile(): PlayerSocialProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_SOCIAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerSocialProfile>;
      if (parsed && typeof parsed.uniqueId === 'string' && isValidUniquePlayerId(parsed.uniqueId)) {
        const sectorId =
          typeof parsed.sectorId === 'string' &&
          BEACON_SECTORS.some((s) => s.id === parsed.sectorId)
            ? parsed.sectorId
            : BEACON_SECTORS[0].id;
        const fallbackCoords = getBeaconCoordinatesForPlayer(sectorId, parsed.uniqueId);
        const locationSource = parsed.locationSource === 'gps' ? 'gps' : 'beacon';
        const lat =
          locationSource === 'gps' && Number.isFinite(parsed.lat)
            ? fuzzGeoCoordinate(Number(parsed.lat))
            : fallbackCoords.lat;
        const lng =
          locationSource === 'gps' && Number.isFinite(parsed.lng)
            ? fuzzGeoCoordinate(Number(parsed.lng))
            : fallbackCoords.lng;
        return {
          uniqueId: parsed.uniqueId.toUpperCase(),
          username: sanitizeUsername(parsed.username, `Explorer_${parsed.uniqueId.slice(-4)}`),
          aoeEnabled: parsed.aoeEnabled !== false,
          radiusKm: sanitizeRadiusKm(parsed.radiusKm),
          locationSource,
          gpsOnly: Boolean(parsed.gpsOnly),
          sectorId,
          lat,
          lng,
          accuracyMeters:
            typeof parsed.accuracyMeters === 'number' && Number.isFinite(parsed.accuracyMeters)
              ? parsed.accuracyMeters
              : null,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  const fresh = createDefaultSocialProfile();
  try {
    window.localStorage.setItem(STORAGE_SOCIAL_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

function saveSocialProfile(profile: PlayerSocialProfile): void {
  try {
    window.localStorage.setItem(STORAGE_SOCIAL_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050509] text-stone-100 p-6">
          <div className="cave-panel max-w-md w-full rounded-[8px] p-6 text-center">
            <h2 className="font-display text-xl font-bold text-amber-200 mb-2">
              Hollowflame Encountered an Issue
            </h2>
            <p className="text-xs text-stone-400 mb-4 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="forge-cta px-5 py-2.5 rounded-[6px] font-display text-xs font-bold uppercase cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function detectTouchCapableViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const mobilePlatform =
    typeof navigator !== 'undefined' &&
    detectMobilePlatform(navigator.userAgent || '', touchPoints) !== 'desktop';
  const narrowOrShortScreen = window.innerWidth < 1024 || window.innerHeight <= 520;
  return coarse || touchPoints > 0 || mobilePlatform || narrowOrShortScreen;
}

function detectHardwareLowEnd(): boolean {
  if (typeof navigator === 'undefined') return false;
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return detectLowEndDevice({
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navWithMem.deviceMemory,
    reducedMotion,
  });
}

function loadTouchSettings(): TouchControlSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_CONTROLS_KEY);
    if (!raw) return { ...DEFAULT_TOUCH_SETTINGS };
    return sanitizeTouchSettings(JSON.parse(raw) as Partial<TouchControlSettings>);
  } catch {
    return { ...DEFAULT_TOUCH_SETTINGS };
  }
}

function loadBounties(): BountyQuest[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_BOUNTIES_KEY);
    if (!raw) return DEFAULT_BOUNTIES.map((b) => ({ ...b }));
    const parsed = JSON.parse(raw) as BountyQuest[];
    if (!Array.isArray(parsed) || parsed.length !== DEFAULT_BOUNTIES.length) {
      return DEFAULT_BOUNTIES.map((b) => ({ ...b }));
    }
    return parsed;
  } catch {
    return DEFAULT_BOUNTIES.map((b) => ({ ...b }));
  }
}

function saveBounties(bounties: BountyQuest[]): void {
  try {
    window.localStorage.setItem(STORAGE_BOUNTIES_KEY, JSON.stringify(bounties));
  } catch {
    // Ignore storage errors
  }
}

function checkFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const el = document.documentElement as FullscreenElement;
  return Boolean(
    (doc.fullscreenEnabled || doc.webkitFullscreenEnabled) &&
      (typeof el.requestFullscreen === 'function' ||
        typeof el.webkitRequestFullscreen === 'function')
  );
}

function getIsFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  realm: 'cavern',
  mode: 'solo',
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  ghostHp: PLAYER_MAX_HP,
  fuel: PLAYER_MAX_FUEL,
  maxFuel: PLAYER_MAX_FUEL,
  score: 0,
  bestScore: 0,
  crystals: 0,
  coins: 0,
  runCoins: 0,
  kills: 0,
  totalKills: 0,
  pvpKills: 0,
  pvpDeaths: 0,
  pvpTargetKills: 5,
  pvpWinnerName: null,
  pvpRespawnSeconds: 0,
  depthLevel: 1,
  elapsedSeconds: 0,
  muted: false,
  selectedMap: 'obsidian',
  equippedWeapon: 'pick_sword',
  equippedOutfit: 'miners_cloak',
  equippedGrenade: 'frag_grenade',
  ownedWeapons: ['pick_sword', 'pulse_pistol'],
  ownedOutfits: ['miners_cloak', 'cyber_recon'],
  ownedGrenades: ['frag_grenade'],
  grenadeAmmo: 3,
  maxGrenadeAmmo: 3,
  grenadeCooldown: 0,
  grenadeKey: DEFAULT_TOUCH_SETTINGS.grenadeKey,
  overdriveTier: 0,
  overdriveKills: 0,
  overdriveThreshold: 20,
  overdriveTimer: 0,
  overdriveActive: false,
  startBoostKind: null,
  startBoostTimer: 0,
  startBoostOfferTimer: 0,
  startBoostAvailable: false,
  buffs: createEmptyPotionBuffs(),
  comboCount: 0,
  comboBanner: '',
  remotePlayerCount: 0,
  roomCode: null,
};

function HollowflameApp() {
  const rootRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CavernGameEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const musicEngineRef = useRef<BackgroundMusicEngine | null>(null);
  const firebaseUserRef = useRef<User | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);

  const hpBarRef = useRef<HTMLDivElement | null>(null);
  const ghostHpBarRef = useRef<HTMLDivElement | null>(null);
  const fuelBarRef = useRef<HTMLDivElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [shopOpen, setShopOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [musicModalOpen, setMusicModalOpen] = useState(false);
  const [musicSettings, setMusicSettings] = useState<MusicSettings>(() => loadMusicSettings());
  const [customTracks, setCustomTracks] = useState<CustomTrackMeta[]>([]);
  const [musicUploadError, setMusicUploadError] = useState<string | null>(null);
  const [musicPlayback, setMusicPlayback] = useState<MusicPlaybackSnapshot>({
    isPlaying: false,
    waitingForGesture: true,
    currentTimeSec: 0,
    durationSec: 0,
    activeTrackId: null,
    activeTitle: 'Soft Piano · Lantern Nocturne',
  });
  const musicSettingsRef = useRef<MusicSettings>(musicSettings);
  const customTracksRef = useRef<CustomTrackMeta[]>(customTracks);
  musicSettingsRef.current = musicSettings;
  customTracksRef.current = customTracks;
  const [mpModalOpen, setMpModalOpen] = useState(false);
  const [mpDefaultMode, setMpDefaultMode] = useState<'coop' | 'pvp'>('coop');
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const [mpSelfId, setMpSelfId] = useState('');
  const [mpConnected, setMpConnected] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [socialInitialTab, setSocialInitialTab] = useState<'radar' | 'friends' | 'requests'>(
    'radar'
  );
  const [socialProfile, setSocialProfile] = useState<PlayerSocialProfile>(() =>
    loadSocialProfile()
  );
  const [socialState, setSocialState] = useState<SocialStateSnapshot>(EMPTY_SOCIAL_STATE);
  const [aoeAlert, setAoeAlert] = useState<AoeAlertEvent | null>(null);
  const [socialError, setSocialError] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsPermission, setGpsPermission] = useState<GpsPermissionState>(() =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'prompt' : 'unsupported'
  );
  const [gpsLiveTracking, setGpsLiveTracking] = useState(false);
  const gpsWatchIdRef = useRef<number | null>(null);
  const aoeAlertTimerRef = useRef<number | null>(null);
  const socialProfileRef = useRef<PlayerSocialProfile>(socialProfile);
  const socialStateRef = useRef<SocialStateSnapshot>(socialState);
  socialProfileRef.current = socialProfile;
  socialStateRef.current = socialState;

  const [initialRoomCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('room') || '').toUpperCase();
  });

  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(true);

  const [dailyStreak, setDailyStreak] = useState(0);
  const [lastDailyClaim, setLastDailyClaim] = useState('');
  const [bounties, setBounties] = useState<BountyQuest[]>(() => loadBounties());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [touchSettings, setTouchSettings] = useState<TouchControlSettings>(() =>
    loadTouchSettings()
  );
  const [autoTouchControls, setAutoTouchControls] = useState<boolean>(() =>
    detectTouchCapableViewport()
  );
  const [autoLowEnd] = useState<boolean>(() => detectHardwareLowEnd());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => getIsFullscreen());
  const [realmFlash, setRealmFlash] = useState<'cyber' | 'cavern' | null>(null);
  const fullscreenSupported = checkFullscreenSupported();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const scheduleCloudSave = useCallback((inv: PlayerInventory, bestScore: number) => {
    const user = firebaseUserRef.current;
    if (!user) return;
    setCloudSynced(false);
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }
    cloudSaveTimerRef.current = window.setTimeout(() => {
      cloudSaveTimerRef.current = null;
      void saveCloudProgress(user, {
        coins: inv.coins,
        bestScore,
        totalKills: inv.totalKills,
        pvpWins: inv.pvpWins,
        dailyStreak: inv.dailyStreak,
        lastDailyClaim: inv.lastDailyClaim,
        equippedWeapon: inv.equippedWeapon,
        equippedOutfit: inv.equippedOutfit,
        ownedWeapons: inv.ownedWeapons,
        ownedOutfits: inv.ownedOutfits,
      })
        .then(() => setCloudSynced(true))
        .catch(() => setCloudSynced(false));
    }, 650);
  }, []);

  const applyRunProgressToBounties = useCallback((delta: RunProgressDelta) => {
    setBounties((prev) => {
      let changed = false;
      const next = prev.map((b) => {
        if (b.claimed) return b;
        let inc = 0;
        if (b.kind === 'kills' && delta.kills) inc = delta.kills;
        if (b.kind === 'christmas_kills' && delta.christmasKills) inc = delta.christmasKills;
        if (b.kind === 'potions' && delta.potions) inc = delta.potions;
        if (b.kind === 'overdrive' && delta.overdrive) inc = delta.overdrive;
        if (b.kind === 'coins' && delta.coins) inc = delta.coins;
        if (inc > 0) {
          changed = true;
          return { ...b, progress: Math.min(b.target, b.progress + inc) };
        }
        return b;
      });
      if (changed) saveBounties(next);
      return changed ? next : prev;
    });
  }, []);

  const effectiveLowPower =
    touchSettings.graphicsQuality === 'low'
      ? true
      : touchSettings.graphicsQuality === 'high'
        ? false
        : autoLowEnd;

  const showTouchControls =
    touchSettings.visibility === 'on'
      ? true
      : touchSettings.visibility === 'off'
        ? false
        : autoTouchControls;

  const anyModalOpen =
    shopOpen || controlsOpen || mpModalOpen || socialModalOpen || musicModalOpen;
  const pendingSocialRequests =
    socialState.incomingPlayRequests.length + socialState.incomingFriendRequests.length;

  useEffect(() => {
    engineRef.current?.setShopOpen(anyModalOpen);
  }, [anyModalOpen]);

  useEffect(() => {
    engineRef.current?.setLowPowerMode(effectiveLowPower);
  }, [effectiveLowPower]);

  useEffect(() => {
    engineRef.current?.setGrenadeKey(touchSettings.grenadeKey);
  }, [touchSettings.grenadeKey]);

  useEffect(() => {
    document.documentElement.dataset.realm = hud.realm;
    document.body.dataset.realm = hud.realm;
  }, [hud.realm]);

  // Background Soft Piano & Custom MP3 Music Engine Lifecycle
  useEffect(() => {
    const player = new BackgroundMusicEngine({
      onPlaybackChange: (snap) => setMusicPlayback(snap),
      onActiveTrackChange: (trackId) => {
        setMusicSettings((prev) => {
          if (prev.activeTrackId === trackId) return prev;
          const next = { ...prev, activeTrackId: trackId };
          saveMusicSettings(next);
          return next;
        });
      },
      onTrackDurationDetected: (trackId, durationSec) => {
        setCustomTracks((prev) =>
          prev.map((t) => (t.id === trackId ? { ...t, durationSec } : t))
        );
      },
    });
    musicEngineRef.current = player;
    player.setSettings(musicSettingsRef.current);

    let active = true;
    void listCustomTracks().then((loaded) => {
      if (!active) return;
      setCustomTracks(loaded);
      player.setTracks(loaded);
    });

    const unlockGesture = () => {
      player.unlockFromGesture();
    };
    window.addEventListener('pointerdown', unlockGesture, { passive: true });
    window.addEventListener('keydown', unlockGesture, { passive: true });

    return () => {
      active = false;
      window.removeEventListener('pointerdown', unlockGesture);
      window.removeEventListener('keydown', unlockGesture);
      player.destroy();
      musicEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    musicEngineRef.current?.setSettings(musicSettings);
  }, [musicSettings]);

  useEffect(() => {
    musicEngineRef.current?.setTracks(customTracks);
  }, [customTracks]);

  useEffect(() => {
    musicEngineRef.current?.setGlobalMuted(hud.muted);
  }, [hud.muted]);

  // Firebase Auth Subscription + Cloud Progress Hydration
  useEffect(() => {
    const unsub = subscribeAuth((user) => {
      firebaseUserRef.current = user;
      if (!user) {
        setAuthUser(null);
        setCloudSynced(true);
        return;
      }
      setAuthUser({
        uid: user.uid,
        displayName: user.displayName || 'Cavern Explorer',
        photoURL: user.photoURL || null,
      });
      setCloudSynced(false);
      void loadCloudProgress(user)
        .then((cloud) => {
          const engine = engineRef.current;
          if (!engine) return;
          if (cloud) {
            engine.hydrateCloudProgress(cloud);
            const merged = engine.getInventory();
            setDailyStreak(merged.dailyStreak);
            setLastDailyClaim(merged.lastDailyClaim);
            scheduleCloudSave(merged, engine.getBestScore());
            showToast('Google Cloud Save Loaded!');
          } else {
            scheduleCloudSave(engine.getInventory(), engine.getBestScore());
          }
          setCloudSynced(true);
        })
        .catch(() => {
          setCloudSynced(false);
        });
    });
    return () => unsub();
  }, [scheduleCloudSave, showToast]);

  // Multiplayer & Live AoE Social WebSocket Client Initialization
  useEffect(() => {
    const mp = new MultiplayerClient({
      onConnectionChange: (connected) => setMpConnected(connected),
      onRoomUpdate: (room, selfId) => {
        setMpRoom(room);
        setMpSelfId(selfId);
        setMpError(null);
        engineRef.current?.syncRoomRoster(room, selfId);
      },
      onMatchStart: (room, selfId) => {
        setMpRoom(room);
        setMpSelfId(selfId);
        setMpModalOpen(false);
        setSocialModalOpen(false);
        setMusicModalOpen(false);
        setShopOpen(false);
        setControlsOpen(false);
        setAoeAlert(null);
        engineRef.current?.startMultiplayerMatch(room, selfId);
      },
      onPeerState: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
      },
      onPeerAttack: (event) => {
        engineRef.current?.triggerRemoteSlash(event);
      },
      onPvpHit: (event) => {
        engineRef.current?.applyPvpHit(event);
      },
      onPvpRespawn: (event) => {
        engineRef.current?.applyPvpRespawn(event);
      },
      onCoopEvent: () => {},
      onError: (message) => {
        setMpError(message);
      },
      onSocialSync: (snapshot) => {
        setSocialState(snapshot);
      },
      onAoeAlert: (alert) => {
        setAoeAlert(alert);
        if (aoeAlertTimerRef.current !== null) {
          window.clearTimeout(aoeAlertTimerRef.current);
        }
        aoeAlertTimerRef.current = window.setTimeout(() => {
          aoeAlertTimerRef.current = null;
          setAoeAlert((curr) =>
            curr && curr.player.uniqueId === alert.player.uniqueId ? null : curr
          );
        }, 9000);
      },
      onFriendRequestReceived: (req) => {
        showToast(`Friend request from ${req.fromUsername}!`);
      },
      onPlayRequestReceived: (req) => {
        showToast(
          `${req.fromUsername} sent a ${req.mode === 'pvp' ? 'PvP Duel' : 'Co-Op'} Play Request!`
        );
      },
      onSocialToast: (message) => {
        setSocialError(null);
        showToast(message);
      },
      onSocialError: (message) => {
        setSocialError(message);
      },
    });
    mpClientRef.current = mp;
    void mp.connect().catch(() => {});
    if (initialRoomCode.length >= 4) {
      setMpModalOpen(true);
    }
    return () => {
      if (aoeAlertTimerRef.current !== null) {
        window.clearTimeout(aoeAlertTimerRef.current);
        aoeAlertTimerRef.current = null;
      }
      mp.disconnect();
      mpClientRef.current = null;
    };
  }, [initialRoomCode, showToast]);

  // Keep server-authoritative AoE presence & identity synced in real time
  useEffect(() => {
    const mp = mpClientRef.current;
    if (!mp) return;
    const status =
      phase === 'playing' || phase === 'paused'
        ? 'playing'
        : mpRoom
          ? 'in_room'
          : 'lobby';
    mp.syncSocialProfile({
      uniqueId: socialProfile.uniqueId,
      username: socialProfile.username,
      weaponId: hud.equippedWeapon,
      outfitId: hud.equippedOutfit,
      status,
      mapId: hud.selectedMap,
      mode: hud.mode,
      realm: hud.realm,
      aoeEnabled: socialProfile.aoeEnabled,
      locationSource: socialProfile.locationSource,
      gpsOnly: socialProfile.gpsOnly,
      lat: socialProfile.lat,
      lng: socialProfile.lng,
      sectorId: socialProfile.sectorId,
      radiusKm: socialProfile.radiusKm,
    });
  }, [
    socialProfile,
    phase,
    mpRoom,
    hud.equippedWeapon,
    hud.equippedOutfit,
    hud.selectedMap,
    hud.mode,
    hud.realm,
  ]);

  useEffect(() => {
    const updateTouchDetection = () => setAutoTouchControls(detectTouchCapableViewport());
    const handleFirstTouch = () => setAutoTouchControls(true);
    const handleFullscreenChange = () => setIsFullscreen(getIsFullscreen());
    const handleVisibilityChange = () => {
      if (document.hidden && engineRef.current?.getPhase() === 'playing') {
        engineRef.current.pauseGame();
      }
    };
    const preventSafariGesture = (e: Event) => e.preventDefault();

    window.addEventListener('resize', updateTouchDetection);
    window.addEventListener('orientationchange', updateTouchDetection);
    window.addEventListener('touchstart', handleFirstTouch, { passive: true });
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('gesturestart', preventSafariGesture, { passive: false });
    document.addEventListener('gesturechange', preventSafariGesture, { passive: false });
    return () => {
      window.removeEventListener('resize', updateTouchDetection);
      window.removeEventListener('orientationchange', updateTouchDetection);
      window.removeEventListener('touchstart', handleFirstTouch);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('gesturestart', preventSafariGesture);
      document.removeEventListener('gesturechange', preventSafariGesture);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    document.body.dataset.state = 'title';
    let lastHpQ = -1;
    let lastGhostQ = -1;
    let lastFuelQ = -1;

    const engine = new CavernGameEngine(canvas, {
      onHudChange: (snapshot) => {
        setHud(snapshot);
      },
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
      },
      onToggleShop: () => {
        setControlsOpen(false);
        setMpModalOpen(false);
        setSocialModalOpen(false);
        setMusicModalOpen(false);
        setShopOpen((prev) => !prev);
      },
      onInventoryMutation: (inv, bestScore) => {
        setDailyStreak(inv.dailyStreak);
        setLastDailyClaim(inv.lastDailyClaim);
        scheduleCloudSave(inv, bestScore);
      },
      onRunProgress: (delta) => {
        applyRunProgressToBounties(delta);
      },
      onLocalStateSync: (state) => {
        mpClientRef.current?.sendPlayerState(state);
      },
      onLocalAttackSync: (attack) => {
        mpClientRef.current?.sendPlayerAttack(attack);
      },
      onFrameBars: (hpRatio, ghostHpRatio, fuelRatio) => {
        const hpQ = Math.round(Math.max(0, Math.min(1, hpRatio)) * 200);
        const ghostQ = Math.round(Math.max(0, Math.min(1, ghostHpRatio)) * 200);
        const fuelQ = Math.round(Math.max(0, Math.min(1, fuelRatio)) * 200);

        if (hpQ !== lastHpQ && hpBarRef.current) {
          lastHpQ = hpQ;
          hpBarRef.current.style.transform = `scaleX(${hpQ / 200})`;
        }
        if (ghostQ !== lastGhostQ && ghostHpBarRef.current) {
          lastGhostQ = ghostQ;
          ghostHpBarRef.current.style.transform = `scaleX(${ghostQ / 200})`;
        }
        if (fuelQ !== lastFuelQ && fuelBarRef.current) {
          lastFuelQ = fuelQ;
          fuelBarRef.current.style.transform = `scaleX(${fuelQ / 200})`;
        }
      },
    });

    engineRef.current = engine;
    const initInv = engine.getInventory();
    setDailyStreak(initInv.dailyStreak);
    setLastDailyClaim(initInv.lastDailyClaim);

    const initialControls = loadTouchSettings();
    engine.setGrenadeKey(initialControls.grenadeKey);
    engine.setLowPowerMode(
      initialControls.graphicsQuality === 'low'
        ? true
        : initialControls.graphicsQuality === 'high'
          ? false
          : detectHardwareLowEnd()
    );
    engine.startLoop();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(false, false);
    }

    (
      window as unknown as {
        __hollowflame?: {
          getPlayerPos: () => { x: number; y: number; aimAngle: number };
          getState: () => string;
          getDebugSnapshot: () => ReturnType<CavernGameEngine['getDebugSnapshot']>;
          getSocialProfile: () => PlayerSocialProfile;
          getSocialState: () => SocialStateSnapshot;
          getMusicState: () => {
            settings: MusicSettings;
            tracks: CustomTrackMeta[];
            playback: MusicPlaybackSnapshot | null;
          };
        };
      }
    ).__hollowflame = {
      getPlayerPos: () => engine.getPlayerPosition(),
      getState: () => engine.getPhase(),
      getDebugSnapshot: () => engine.getDebugSnapshot(),
      getSocialProfile: () => socialProfileRef.current,
      getSocialState: () => socialStateRef.current,
      getMusicState: () => ({
        settings: musicSettingsRef.current,
        tracks: customTracksRef.current,
        playback: musicEngineRef.current?.getSnapshot() ?? null,
      }),
    };

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [applyRunProgressToBounties, scheduleCloudSave]);

  const handleTouchMove = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchMove(x, y);
  }, []);

  const handleTouchAttack = useCallback((held: boolean, autoRepeat: boolean) => {
    engineRef.current?.setTouchAttack(held, autoRepeat);
  }, []);

  const handleThrowGrenade = useCallback(() => {
    engineRef.current?.triggerGrenadeThrow();
  }, []);

  const handleToggleRealm = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextRealm = hud.realm === 'cyber' ? 'cavern' : 'cyber';
    engine.setRealm(nextRealm);
    setRealmFlash(nextRealm);
    window.setTimeout(() => {
      setRealmFlash((curr) => (curr === nextRealm ? null : curr));
    }, 480);
    showToast(
      nextRealm === 'cyber'
        ? 'Secret Modern Tech Realm Unlocked: Neo-Apex Citadel!'
        : 'Returned to Subterranean Cavern Realm'
    );
  }, [hud.realm, showToast]);

  const handleUpdateTouchSettings = useCallback((patch: Partial<TouchControlSettings>) => {
    setTouchSettings((prev) => {
      const next = sanitizeTouchSettings({ ...prev, ...patch });
      try {
        window.localStorage.setItem(STORAGE_CONTROLS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleResetTouchSettings = useCallback(() => {
    const next = { ...DEFAULT_TOUCH_SETTINGS };
    setTouchSettings(next);
    try {
      window.localStorage.setItem(STORAGE_CONTROLS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const doc = document as FullscreenDocument;
    const target = (rootRef.current ?? document.documentElement) as FullscreenElement;

    try {
      if (getIsFullscreen()) {
        if (typeof doc.exitFullscreen === 'function') {
          void Promise.resolve(doc.exitFullscreen()).catch(() => {});
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
        }
      } else {
        if (typeof target.requestFullscreen === 'function') {
          void Promise.resolve(
            target.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
          ).catch(() => {});
        } else if (typeof target.webkitRequestFullscreen === 'function') {
          void Promise.resolve(target.webkitRequestFullscreen()).catch(() => {});
        }
        window.scrollTo(0, 1);
      }
    } catch {
      // Ignore fullscreen restrictions
    }
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        showToast(`Welcome, ${user.displayName || 'Explorer'}!`);
      }
    } catch {
      showToast('Google sign-in failed. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogle();
    showToast('Signed out of Google Cloud Save.');
  };

  const todayKey = getTodayDateKey();
  const dailyClaimable = lastDailyClaim !== todayKey;

  const handleClaimDailyChest = () => {
    if (!dailyClaimable) {
      showToast('Come back tomorrow for your next Daily Chest!');
      return;
    }
    const nextStreak = dailyStreak + 1;
    const reward = getDailyRewardCoins(nextStreak);
    engineRef.current?.claimDailyChest(reward, nextStreak, todayKey);
    showToast(`Daily Chest Day ${nextStreak}: +${reward} Gold!`);
  };

  const handleClaimBounty = (bountyId: string) => {
    const found = bounties.find((b) => b.id === bountyId);
    if (!found || found.claimed || found.progress < found.target) return;
    engineRef.current?.grantBonusCoins(found.rewardCoins, `+${found.rewardCoins} BOUNTY!`);
    const next = bounties.map((b) =>
      b.id === bountyId ? { ...b, claimed: true } : b
    );
    setBounties(next);
    saveBounties(next);
    showToast(`Bounty Claimed: +${found.rewardCoins} Gold!`);
  };

  const handleSelectMode = (nextMode: GameMode) => {
    engineRef.current?.setMode(nextMode);
  };

  const handleSelectMap = (mapId: MapId) => {
    engineRef.current?.setMap(mapId);
  };

  const handleOpenMultiplayer = (mpMode: 'coop' | 'pvp') => {
    setMpDefaultMode(mpMode);
    setMpError(null);
    setShopOpen(false);
    setControlsOpen(false);
    setSocialModalOpen(false);
    setMusicModalOpen(false);
    setMpModalOpen(true);
  };

  const handleOpenSocial = (tab: 'radar' | 'friends' | 'requests' = 'radar') => {
    setSocialError(null);
    setSocialInitialTab(tab);
    setShopOpen(false);
    setControlsOpen(false);
    setMpModalOpen(false);
    setMusicModalOpen(false);
    setSocialModalOpen(true);
  };

  const handleOpenMusic = () => {
    setMusicUploadError(null);
    setShopOpen(false);
    setControlsOpen(false);
    setMpModalOpen(false);
    setSocialModalOpen(false);
    setMusicModalOpen(true);
  };

  const handleUpdateMusicSettings = useCallback((patch: Partial<MusicSettings>) => {
    musicEngineRef.current?.unlockFromGesture();
    setMusicSettings((prev) => {
      const next = sanitizeMusicSettings({ ...prev, ...patch });
      saveMusicSettings(next);
      return next;
    });
  }, []);

  const handleSelectPianoPreset = useCallback(
    (presetId: string) => {
      handleUpdateMusicSettings({ source: 'piano', pianoPresetId: presetId, enabled: true });
    },
    [handleUpdateMusicSettings]
  );

  const handleSelectCustomTrack = useCallback((trackId: string) => {
    musicEngineRef.current?.playCustomTrack(trackId);
    setMusicSettings((prev) => {
      const next = sanitizeMusicSettings({
        ...prev,
        enabled: true,
        source: 'custom',
        activeTrackId: trackId,
      });
      saveMusicSettings(next);
      return next;
    });
  }, []);

  const handleUploadMp3Files = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setMusicUploadError(null);

      const added: CustomTrackMeta[] = [];
      let firstError: string | null = null;

      for (const file of files) {
        const check = validateAudioFile(file);
        if (!check.ok) {
          if (!firstError) firstError = check.error;
          continue;
        }
        const id = `trk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const meta: CustomTrackMeta = {
          id,
          name: formatTrackTitle(file.name),
          fileName: file.name,
          sizeBytes: file.size,
          durationSec: null,
          addedAt: Date.now() + added.length,
          mimeType: file.type || 'audio/mpeg',
        };
        await saveCustomTrack({ ...meta, blob: file });
        added.push(meta);
      }

      if (firstError) {
        setMusicUploadError(firstError);
      }

      if (added.length > 0) {
        const nextTracks = [...customTracksRef.current, ...added];
        setCustomTracks(nextTracks);
        musicEngineRef.current?.setTracks(nextTracks);
        musicEngineRef.current?.playCustomTrack(added[0].id);
        setMusicSettings((prev) => {
          const next = sanitizeMusicSettings({
            ...prev,
            enabled: true,
            source: 'custom',
            activeTrackId: added[0].id,
          });
          saveMusicSettings(next);
          return next;
        });
        showToast(
          added.length === 1
            ? `Added "${added[0].name}" to background music!`
            : `Added ${added.length} MP3 tracks to background music!`
        );
      }
    },
    [showToast]
  );

  const handleDeleteCustomTrack = useCallback(
    async (trackId: string) => {
      await deleteCustomTrack(trackId);
      const remaining = customTracksRef.current.filter((t) => t.id !== trackId);
      setCustomTracks(remaining);
      musicEngineRef.current?.setTracks(remaining);
      setMusicSettings((prev) => {
        const nextSource = remaining.length === 0 && prev.source === 'custom' ? 'piano' : prev.source;
        const nextActive =
          prev.activeTrackId === trackId ? remaining[0]?.id ?? null : prev.activeTrackId;
        const next = sanitizeMusicSettings({
          ...prev,
          source: nextSource,
          activeTrackId: nextActive,
        });
        saveMusicSettings(next);
        return next;
      });
    },
    []
  );

  const updateSocialProfile = useCallback(
    (updater: (prev: PlayerSocialProfile) => PlayerSocialProfile) => {
      setSocialProfile((prev) => {
        const next = updater(prev);
        saveSocialProfile(next);
        return next;
      });
    },
    []
  );

  const handleUpdateUsername = useCallback(
    (rawName: string) => {
      const cleaned = sanitizeUsername(rawName, socialProfileRef.current.username);
      updateSocialProfile((prev) => ({ ...prev, username: cleaned }));
      showToast(`Username updated to ${cleaned}`);
    },
    [showToast, updateSocialProfile]
  );

  const handleToggleAoe = useCallback(
    (enabled: boolean) => {
      updateSocialProfile((prev) => ({ ...prev, aoeEnabled: enabled }));
      showToast(enabled ? 'AoE Proximity Radar Active' : 'AoE Proximity Radar Paused');
    },
    [showToast, updateSocialProfile]
  );

  const handleChangeRadius = useCallback(
    (radiusKm: AoeRadiusKm) => {
      updateSocialProfile((prev) => ({ ...prev, radiusKm }));
    },
    [updateSocialProfile]
  );

  const stopLiveGpsWatch = useCallback(() => {
    if (
      gpsWatchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    setGpsLiveTracking(false);
  }, []);

  const startLiveGpsWatch = useCallback(
    (announceToast: boolean) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsPermission('unsupported');
        setSocialError(
          'Real-life GPS geolocation is not supported on this device. Use a Virtual Beacon below.'
        );
        return;
      }
      setSocialError(null);
      setGpsBusy(true);
      stopLiveGpsWatch();

      let firstFix = true;
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setGpsBusy(false);
          setGpsPermission('granted');
          setGpsLiveTracking(true);
          setSocialError(null);
          const lat = fuzzGeoCoordinate(pos.coords.latitude);
          const lng = fuzzGeoCoordinate(pos.coords.longitude);
          const accuracyMeters = Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null;
          updateSocialProfile((prev) => ({
            ...prev,
            locationSource: 'gps',
            lat,
            lng,
            accuracyMeters,
            aoeEnabled: true,
          }));
          if (firstFix && announceToast) {
            showToast('Real-Life GPS Radar locked! Scanning nearby players.');
          }
          firstFix = false;
        },
        (err) => {
          setGpsBusy(false);
          setGpsLiveTracking(false);
          if (err.code === 1) {
            setGpsPermission('denied');
            setSocialError(
              'Location permission denied. Allow Location access in your browser site settings to radar real-life players.'
            );
          } else if (err.code === 3) {
            setSocialError('GPS signal timed out. Move near a window or tap Refresh GPS.');
          } else {
            setSocialError(
              'Could not read real-life GPS position right now. Tap Retry GPS or select a Virtual Beacon.'
            );
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
      );
      gpsWatchIdRef.current = watchId;
    },
    [showToast, stopLiveGpsWatch, updateSocialProfile]
  );

  // Automatically check browser Geolocation permission and start live GPS tracking if already granted
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermission('unsupported');
      return;
    }
    let active = true;
    let permStatus: PermissionStatus | null = null;
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      void navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (!active) return;
          permStatus = status;
          const mapState = (s: PermissionState): GpsPermissionState =>
            s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'prompt';
          setGpsPermission(mapState(status.state));
          if (status.state === 'granted') {
            startLiveGpsWatch(false);
          }
          status.onchange = () => {
            if (!active) return;
            const nextState = mapState(status.state);
            setGpsPermission(nextState);
            if (nextState === 'granted') {
              startLiveGpsWatch(false);
            } else if (nextState === 'denied') {
              stopLiveGpsWatch();
            }
          };
        })
        .catch(() => {
          // Permissions API unsupported for geolocation in some browsers (e.g. Safari)
        });
    }
    return () => {
      active = false;
      if (permStatus) permStatus.onchange = null;
      stopLiveGpsWatch();
    };
  }, [startLiveGpsWatch, stopLiveGpsWatch]);

  const handleToggleGpsOnly = useCallback(
    (gpsOnly: boolean) => {
      updateSocialProfile((prev) => ({ ...prev, gpsOnly }));
    },
    [updateSocialProfile]
  );

  const handleChangeSector = useCallback(
    (sectorId: string) => {
      stopLiveGpsWatch();
      updateSocialProfile((prev) => {
        const coords = getBeaconCoordinatesForPlayer(sectorId, prev.uniqueId);
        return {
          ...prev,
          locationSource: 'beacon',
          sectorId,
          lat: coords.lat,
          lng: coords.lng,
          accuracyMeters: null,
        };
      });
    },
    [stopLiveGpsWatch, updateSocialProfile]
  );

  const handleUseGps = useCallback(() => {
    startLiveGpsWatch(true);
  }, [startLiveGpsWatch]);

  const handleSendFriendRequest = useCallback((query: string) => {
    setSocialError(null);
    void mpClientRef.current
      ?.sendFriendRequest(query)
      .catch(() => setSocialError('Could not send friend request.'));
  }, []);

  const handleRespondFriendRequest = useCallback((fromUniqueId: string, accept: boolean) => {
    setSocialError(null);
    void mpClientRef.current
      ?.respondFriendRequest(fromUniqueId, accept)
      .catch(() => setSocialError('Could not update friend request.'));
  }, []);

  const handleRemoveFriend = useCallback((friendUniqueId: string) => {
    setSocialError(null);
    void mpClientRef.current
      ?.removeFriend(friendUniqueId)
      .catch(() => setSocialError('Could not remove friend.'));
  }, []);

  const handleSendPlayRequest = useCallback(
    (targetUniqueId: string, mode: 'coop' | 'pvp', mapId: MapId) => {
      setSocialError(null);
      void mpClientRef.current
        ?.sendPlayRequest({ targetUniqueId, mode, mapId })
        .catch(() => setSocialError('Could not send play request.'));
    },
    []
  );

  const handleRespondPlayRequest = useCallback((requestId: string, accept: boolean) => {
    setSocialError(null);
    void mpClientRef.current
      ?.respondPlayRequest(requestId, accept)
      .catch(() => setSocialError('Could not respond to play request.'));
  }, []);

  const handleCreateRoom = (mode: 'coop' | 'pvp', mapId: MapId, playerName: string) => {
    setMpError(null);
    void mpClientRef.current
      ?.createRoom({
        mode,
        mapId,
        playerName,
        weaponId: hud.equippedWeapon,
        outfitId: hud.equippedOutfit,
      })
      .catch(() => setMpError('Failed to connect to multiplayer server.'));
  };

  const handleJoinRoom = (code: string, playerName: string) => {
    setMpError(null);
    void mpClientRef.current
      ?.joinRoom({
        code,
        playerName,
        weaponId: hud.equippedWeapon,
        outfitId: hud.equippedOutfit,
      })
      .catch(() => setMpError('Failed to join room.'));
  };

  const handleTitle = () => {
    setShopOpen(false);
    setControlsOpen(false);
    setSocialModalOpen(false);
    if (mpRoom) {
      mpClientRef.current?.leaveRoom();
      engineRef.current?.leaveMultiplayer();
    }
    engineRef.current?.returnToTitle();
  };

  return (
    <main
      ref={rootRef}
      data-realm={hud.realm}
      className="relative w-screen h-[100dvh] overflow-hidden bg-[#030306] touch-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        className="block w-full h-full outline-none cursor-default touch-none"
        aria-label="Hollowflame subterranean dungeon game canvas"
      />

      {phase === 'title' && (
        <TitleOverlay
          realm={hud.realm}
          bestScore={hud.bestScore}
          coins={hud.coins}
          totalKills={hud.totalKills}
          mode={hud.mode}
          selectedMap={hud.selectedMap}
          equippedWeapon={hud.equippedWeapon}
          equippedOutfit={hud.equippedOutfit}
          equippedGrenade={hud.equippedGrenade}
          grenadeKey={touchSettings.grenadeKey}
          isFullscreen={isFullscreen}
          lowPowerMode={effectiveLowPower}
          muted={hud.muted}
          authUser={authUser}
          authBusy={authBusy}
          cloudSynced={cloudSynced}
          dailyClaimable={dailyClaimable}
          dailyStreak={dailyStreak}
          bounties={bounties}
          toastMessage={toastMessage}
          playerUniqueId={socialProfile.uniqueId}
          nearbyPlayersCount={socialState.nearbyPlayers.length}
          pendingSocialRequests={pendingSocialRequests}
          musicEnabled={musicSettings.enabled && !hud.muted}
          musicCustomCount={customTracks.length}
          onToggleRealm={handleToggleRealm}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSelectMode={handleSelectMode}
          onSelectMap={handleSelectMap}
          onStart={() => {
            setShopOpen(false);
            setControlsOpen(false);
            setSocialModalOpen(false);
            setMusicModalOpen(false);
            engineRef.current?.startGame(false);
          }}
          onOpenMultiplayer={handleOpenMultiplayer}
          onOpenSocial={handleOpenSocial}
          onOpenMusic={handleOpenMusic}
          onOpenShop={() => {
            setControlsOpen(false);
            setMpModalOpen(false);
            setSocialModalOpen(false);
            setMusicModalOpen(false);
            setShopOpen(true);
          }}
          onOpenControls={() => {
            setShopOpen(false);
            setMpModalOpen(false);
            setSocialModalOpen(false);
            setMusicModalOpen(false);
            setControlsOpen(true);
          }}
          onToggleFullscreen={handleToggleFullscreen}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onGoogleSignOut={() => void handleGoogleSignOut()}
          onClaimDailyChest={handleClaimDailyChest}
          onClaimBounty={handleClaimBounty}
        />
      )}

      {/* Brief Power-Surge Flash on Pull-Chain Realm Switch */}
      {realmFlash && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none animate-realm-surge"
          style={{
            background:
              realmFlash === 'cyber'
                ? 'radial-gradient(circle at 60% 10%, rgba(34, 211, 238, 0.65) 0%, rgba(6, 182, 212, 0.2) 55%, rgba(2, 6, 23, 0.1) 100%)'
                : 'radial-gradient(circle at 60% 10%, rgba(251, 191, 36, 0.6) 0%, rgba(217, 119, 6, 0.18) 55%, rgba(12, 8, 4, 0.1) 100%)',
          }}
        />
      )}

      {phase === 'playing' && (
        <GameHud
          hud={hud}
          hpBarRef={hpBarRef}
          ghostHpBarRef={ghostHpBarRef}
          fuelBarRef={fuelBarRef}
          isFullscreen={isFullscreen}
          nearbyPlayersCount={socialState.nearbyPlayers.length}
          pendingSocialRequests={pendingSocialRequests}
          musicEnabled={musicSettings.enabled && !hud.muted}
          onToggleFullscreen={handleToggleFullscreen}
          onOpenSocial={() =>
            handleOpenSocial(pendingSocialRequests > 0 ? 'requests' : 'radar')
          }
          onOpenMusic={handleOpenMusic}
          onOpenControls={() => {
            setShopOpen(false);
            setSocialModalOpen(false);
            setMusicModalOpen(false);
            setControlsOpen(true);
          }}
          onOpenShop={() => {
            setControlsOpen(false);
            setSocialModalOpen(false);
            setMusicModalOpen(false);
            setShopOpen(true);
          }}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
          onRestart={() => {
            setShopOpen(false);
            setControlsOpen(false);
            setSocialModalOpen(false);
            engineRef.current?.startGame(true);
          }}
          onThrowGrenade={handleThrowGrenade}
          onActivateStartBoost={(kind) => engineRef.current?.activateStartBoost(kind)}
        />
      )}

      {phase === 'playing' && !anyModalOpen && showTouchControls && (
        <TouchControls
          settings={touchSettings}
          realm={hud.realm}
          isRanged={getWeaponDef(hud.equippedWeapon).combatType === 'ranged'}
          grenadeAmmo={hud.grenadeAmmo}
          grenadeCooldown={hud.grenadeCooldown}
          onMove={handleTouchMove}
          onAttackChange={handleTouchAttack}
          onThrowGrenade={handleThrowGrenade}
        />
      )}

      {(phase === 'paused' || phase === 'gameover') && !anyModalOpen && (
        <StatusModal
          hud={hud}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => {
            setShopOpen(false);
            setControlsOpen(false);
            engineRef.current?.startGame(true);
          }}
          onOpenShop={() => {
            setControlsOpen(false);
            setShopOpen(true);
          }}
          onOpenControls={() => {
            setShopOpen(false);
            setControlsOpen(true);
          }}
          onTitle={handleTitle}
        />
      )}

      {shopOpen && (
        <ShopModal
          hud={hud}
          onBuyOrEquipWeapon={(id) => engineRef.current?.buyOrEquipWeapon(id)}
          onBuyOrEquipOutfit={(id) => engineRef.current?.buyOrEquipOutfit(id)}
          onBuyOrEquipGrenade={(id) => engineRef.current?.buyOrEquipGrenade(id)}
          onClose={() => setShopOpen(false)}
        />
      )}

      {mpModalOpen && (
        <MultiplayerModal
          defaultMode={mpDefaultMode}
          defaultMap={hud.selectedMap}
          defaultPlayerName={socialProfile.username || authUser?.displayName || 'Lantern Knight'}
          room={mpRoom}
          selfId={mpSelfId}
          connected={mpConnected}
          errorMsg={mpError}
          initialJoinCode={initialRoomCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onUpdateConfig={(m, mapId) => mpClientRef.current?.updateRoomConfig(m, mapId)}
          onStartMatch={() => mpClientRef.current?.startMatch()}
          onLeaveRoom={() => {
            mpClientRef.current?.leaveRoom();
            engineRef.current?.leaveMultiplayer();
          }}
          onClose={() => setMpModalOpen(false)}
        />
      )}

      {socialModalOpen && (
        <SocialRadarModal
          realm={hud.realm}
          selectedMap={hud.selectedMap}
          lowPowerMode={effectiveLowPower}
          connected={mpConnected}
          profile={socialProfile}
          social={socialState}
          socialError={socialError}
          gpsBusy={gpsBusy}
          gpsPermission={gpsPermission}
          gpsLiveTracking={gpsLiveTracking}
          initialTab={socialInitialTab}
          onUpdateUsername={handleUpdateUsername}
          onToggleAoe={handleToggleAoe}
          onToggleGpsOnly={handleToggleGpsOnly}
          onChangeRadius={handleChangeRadius}
          onChangeSector={handleChangeSector}
          onUseGps={handleUseGps}
          onSendFriendRequest={handleSendFriendRequest}
          onRespondFriendRequest={handleRespondFriendRequest}
          onRemoveFriend={handleRemoveFriend}
          onSendPlayRequest={handleSendPlayRequest}
          onRespondPlayRequest={handleRespondPlayRequest}
          onClose={() => setSocialModalOpen(false)}
        />
      )}

      {musicModalOpen && (
        <MusicModal
          realm={hud.realm}
          settings={musicSettings}
          playback={musicPlayback}
          tracks={customTracks}
          uploadError={musicUploadError}
          globalMuted={hud.muted}
          onUpdateSettings={handleUpdateMusicSettings}
          onSelectPianoPreset={handleSelectPianoPreset}
          onSelectCustomTrack={handleSelectCustomTrack}
          onStepTrack={(dir) => musicEngineRef.current?.stepTrack(dir)}
          onSeekCustom={(sec) => musicEngineRef.current?.seekCustom(sec)}
          onUploadFiles={(files) => void handleUploadMp3Files(files)}
          onDeleteTrack={(id) => void handleDeleteCustomTrack(id)}
          onToggleGlobalMute={() => engineRef.current?.toggleMute()}
          onClose={() => setMusicModalOpen(false)}
        />
      )}

      {controlsOpen && (
        <ControlsModal
          settings={touchSettings}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          autoLowEnd={autoLowEnd}
          onUpdate={handleUpdateTouchSettings}
          onReset={handleResetTouchSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onClose={() => setControlsOpen(false)}
        />
      )}

      <LiveSocialAlerts
        realm={hud.realm}
        selectedMap={hud.selectedMap}
        incomingPlayRequests={socialState.incomingPlayRequests}
        incomingFriendRequests={socialState.incomingFriendRequests}
        aoeAlert={socialModalOpen ? null : aoeAlert}
        onRespondPlayRequest={handleRespondPlayRequest}
        onRespondFriendRequest={handleRespondFriendRequest}
        onSendPlayRequest={handleSendPlayRequest}
        onDismissAoeAlert={() => setAoeAlert(null)}
      />

      <OfflineIndicator />
    </main>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <HollowflameApp />
    </AppErrorBoundary>
  );
}
