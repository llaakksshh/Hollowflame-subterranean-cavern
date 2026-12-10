import React, { useState } from 'react';
import {
  getGrenadeDef,
  getMapDef,
  getOutfitDef,
  getRealmMaps,
  getWeaponDef,
} from '../game/catalog';
import { formatKeyBindLabel, getDailyRewardCoins } from '../game/rules';
import type {
  BountyQuest,
  GameMode,
  GameRealm,
  GrenadeId,
  MapDef,
  MapId,
  OutfitId,
  WeaponId,
} from '../game/types';
import { GrenadeArt, OutfitArt, WeaponArt } from './ItemArt';
import { PullChainEasterEgg } from './PullChainEasterEgg';
import { PWAInstallButton } from './PWAInstallButton';

const ENEMY_PLURAL: Record<string, string> = {
  bat: 'Bats',
  zombie: 'Zombies',
  golem: 'Golems',
  robot: 'Robots',
  elf: 'Elves',
  snowman: 'Snowmen',
  yeti: 'Yetis',
  drone: 'Assault Drones',
  cyber_mech: 'Cyber-Mechs',
  apex_juggernaut: 'Apex Juggernauts',
};

export interface AuthUserSummary {
  uid: string;
  displayName: string;
  photoURL: string | null;
}

interface TitleOverlayProps {
  realm: GameRealm;
  bestScore: number;
  coins: number;
  totalKills: number;
  mode: GameMode;
  selectedMap: MapId;
  equippedWeapon: WeaponId;
  equippedOutfit: OutfitId;
  equippedGrenade: GrenadeId;
  grenadeKey: string;
  isFullscreen: boolean;
  lowPowerMode: boolean;
  muted: boolean;
  authUser: AuthUserSummary | null;
  authBusy: boolean;
  cloudSynced: boolean;
  dailyClaimable: boolean;
  dailyStreak: number;
  bounties: BountyQuest[];
  toastMessage: string | null;
  playerUniqueId: string;
  nearbyPlayersCount: number;
  pendingSocialRequests: number;
  musicEnabled: boolean;
  musicCustomCount: number;
  onToggleRealm: () => void;
  onToggleMute: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectMap: (mapId: MapId) => void;
  onStart: () => void;
  onOpenMultiplayer: (mode: 'coop' | 'pvp') => void;
  onOpenSocial: (tab?: 'radar' | 'friends' | 'requests') => void;
  onOpenMusic: () => void;
  onOpenShop: () => void;
  onOpenControls: () => void;
  onToggleFullscreen: () => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onClaimDailyChest: () => void;
  onClaimBounty: (bountyId: string) => void;
}

/** Distinct custom SVG corner filigree rendered inside each map card so every biome border stays hand-crafted */
const MapCardThemeOrnament: React.FC<{ map: MapDef; active: boolean }> = ({ map, active }) => {
  const op = active ? 0.95 : 0.65;
  if (map.id === 'obsidian') {
    return (
      <svg
        viewBox="0 0 200 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full z-20"
        style={{ opacity: op }}
        aria-hidden="true"
      >
        <polygon points="0,0 18,0 0,18" fill="#8ad8f0" fillOpacity="0.46" />
        <polygon points="200,0 182,0 200,18" fill="#8ad8f0" fillOpacity="0.46" />
        <polygon points="0,120 18,120 0,102" fill="#e89c31" fillOpacity="0.44" />
        <polygon points="200,120 182,120 200,102" fill="#e89c31" fillOpacity="0.44" />
        <path d="M5 14 L5 5 L14 5" fill="none" stroke="#d8f2fc" strokeWidth="1.8" />
        <path d="M195 14 L195 5 L186 5" fill="none" stroke="#d8f2fc" strokeWidth="1.8" />
        <path d="M5 106 L5 115 L14 115" fill="none" stroke="#f5d896" strokeWidth="1.8" />
        <path d="M195 106 L195 115 L186 115" fill="none" stroke="#f5d896" strokeWidth="1.8" />
      </svg>
    );
  }
  if (map.id === 'fungal') {
    return (
      <svg
        viewBox="0 0 200 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full z-20"
        style={{ opacity: op }}
        aria-hidden="true"
      >
        <path d="M4 22 Q4 4 22 4" fill="none" stroke="#44c995" strokeWidth="2.2" />
        <path d="M196 22 Q196 4 178 4" fill="none" stroke="#44c995" strokeWidth="2.2" />
        <path d="M4 98 Q4 116 22 116" fill="none" stroke="#2eb280" strokeWidth="2.2" />
        <path d="M196 98 Q196 116 178 116" fill="none" stroke="#2eb280" strokeWidth="2.2" />
        <circle cx="9" cy="9" r="2.6" fill="#a7eccc" />
        <circle cx="191" cy="9" r="2.6" fill="#a7eccc" />
        <circle cx="9" cy="111" r="2.6" fill="#44c995" />
        <circle cx="191" cy="111" r="2.6" fill="#44c995" />
      </svg>
    );
  }
  if (map.id === 'basalt') {
    return (
      <svg
        viewBox="0 0 200 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full z-20"
        style={{ opacity: op }}
        aria-hidden="true"
      >
        <path d="M3 20 L3 3 L24 3 L18 7 L7 7 L7 16 Z" fill="#ec8f44" fillOpacity="0.82" />
        <path d="M197 20 L197 3 L176 3 L182 7 L193 7 L193 16 Z" fill="#ec8f44" fillOpacity="0.82" />
        <path d="M3 100 L3 117 L24 117 L18 113 L7 113 L7 104 Z" fill="#d94438" fillOpacity="0.85" />
        <path d="M197 100 L197 117 L176 117 L182 113 L193 113 L193 104 Z" fill="#d94438" fillOpacity="0.85" />
        <line x1="36" y1="3" x2="164" y2="3" stroke="#e2722a" strokeWidth="1" strokeDasharray="8 6" strokeOpacity="0.7" />
        <line x1="36" y1="117" x2="164" y2="117" stroke="#d94438" strokeWidth="1" strokeDasharray="8 6" strokeOpacity="0.7" />
      </svg>
    );
  }
  if (map.id === 'christmas') {
    return (
      <svg
        viewBox="0 0 200 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full z-20"
        style={{ opacity: op }}
        aria-hidden="true"
      >
        <path d="M2 16 L16 2 M2 24 L24 2" stroke="#b6e0f8" strokeWidth="1.5" />
        <path d="M198 16 L184 2 M198 24 L176 2" stroke="#b6e0f8" strokeWidth="1.5" />
        <path d="M2 104 L16 118 M2 96 L24 118" stroke="#e46c6c" strokeWidth="1.5" />
        <path d="M198 104 L184 118 M198 96 L176 118" stroke="#e46c6c" strokeWidth="1.5" />
        <circle cx="8" cy="8" r="2.8" fill="#d93b3b" stroke="#f6e49a" strokeWidth="0.9" />
        <circle cx="192" cy="8" r="2.8" fill="#d93b3b" stroke="#f6e49a" strokeWidth="0.9" />
        <circle cx="8" cy="112" r="2.8" fill="#2ea864" stroke="#e8f4fc" strokeWidth="0.9" />
        <circle cx="192" cy="112" r="2.8" fill="#2ea864" stroke="#e8f4fc" strokeWidth="0.9" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 360 120"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
      style={{ opacity: 0.96 }}
      aria-hidden="true"
    >
      <path d="M4 26 L4 4 L34 4" fill="none" stroke="#38c6d9" strokeWidth="2.4" />
      <path d="M356 26 L356 4 L326 4" fill="none" stroke="#38c6d9" strokeWidth="2.4" />
      <path d="M4 94 L4 116 L34 116" fill="none" stroke="#e89c31" strokeWidth="2.4" />
      <path d="M356 94 L356 116 L326 116" fill="none" stroke="#e89c31" strokeWidth="2.4" />
      <line x1="48" y1="5" x2="112" y2="5" stroke="#7ad8e6" strokeWidth="1.4" />
      <line x1="248" y1="115" x2="312" y2="115" stroke="#e89c31" strokeWidth="1.4" />
    </svg>
  );
};

/** Signature Swordigo Right-Edge Slanted Blade Ribbon Button */
interface SwordigoRibbonButtonProps {
  label: string;
  sublabel?: string;
  badgeCount?: number;
  widthClass: string;
  isCyber: boolean;
  primary?: boolean;
  dataStart?: boolean;
  testId?: string;
  onClick: () => void;
}

const SwordigoRibbonButton: React.FC<SwordigoRibbonButtonProps> = ({
  label,
  sublabel,
  badgeCount,
  widthClass,
  isCyber,
  primary,
  dataStart,
  testId,
  onClick,
}) => {
  const gradId = `swordigo-ribbon-${label.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const edgeId = `swordigo-edge-${label.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const topStroke = isCyber ? '#94ecfa' : '#f2fbfe';
  const bottomStroke = isCyber ? '#48d0e4' : '#dff5fc';
  const topFill = primary
    ? isCyber
      ? '#12384c'
      : '#172b3a'
    : isCyber
      ? '#0b2232'
      : '#101d28';
  const botFill = primary
    ? isCyber
      ? '#071724'
      : '#08121b'
    : isCyber
      ? '#06111b'
      : '#060d14';

  return (
    <button
      type="button"
      data-start={dataStart ? 'true' : undefined}
      data-testid={testId}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className={`swordigo-ribbon group relative flex items-center justify-center cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 h-[56px] sm:h-[68px] lg:h-[76px] landscape-compact:h-[44px] ${widthClass}`}
    >
      {/* Slanted Trapezoid Blade Surface with Luminous Top & Bottom Silver Highlight Lines (zero CSS filter stall) */}
      <svg
        viewBox="0 0 360 76"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={topFill} stopOpacity="0.93" />
            <stop offset="52%" stopColor={botFill} stopOpacity="0.97" />
            <stop offset="100%" stopColor="#040a10" stopOpacity="0.99" />
          </linearGradient>
          <linearGradient id={edgeId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={topStroke} stopOpacity="0.16" />
            <stop offset="22%" stopColor={topStroke} stopOpacity="0.96" />
            <stop offset="100%" stopColor={topStroke} stopOpacity="1" />
          </linearGradient>
        </defs>
        {/* Crisp vector underside shadow (replaces expensive CSS drop-shadow filter) */}
        <polygon points="14,7 360,7 360,76 68,76" fill="#02070c" fillOpacity="0.58" />
        {/* Dark obsidian slanted trapezoid (top extends further left than bottom, matching Swordigo) */}
        <polygon points="8,3 360,3 360,70 64,70" fill={`url(#${gradId})`} />
        {/* Soft inner top specular sheen */}
        <polygon points="14,5 360,5 360,23 28,23" fill="#d8f2fc" fillOpacity={primary ? '0.09' : '0.05'} />
        {/* Crisp luminous silver-white top edge line */}
        <line x1="8" y1="3" x2="360" y2="3" stroke={`url(#${edgeId})`} strokeWidth="2.4" />
        {/* Crisp luminous silver-white bottom bevel line */}
        <line x1="60" y1="70" x2="360" y2="70" stroke={bottomStroke} strokeWidth="2.4" strokeOpacity="0.94" />
        {/* Subtle left diagonal bevel shimmer */}
        <line x1="8" y1="3" x2="64" y2="70" stroke={topStroke} strokeWidth="1.2" strokeOpacity="0.24" />
      </svg>

      {/* Crisp Centered Blade Label */}
      <div className="relative z-10 flex flex-col items-center justify-center pl-10 sm:pl-12 pr-4 sm:pr-6 leading-none">
        <div className="flex items-center gap-2">
          <span
            className={`font-display text-lg sm:text-[23px] lg:text-[26px] landscape-compact:text-base font-bold tracking-[0.06em] whitespace-nowrap hud-text-shadow ${
              primary
                ? isCyber
                  ? 'text-[#e8fbff]'
                  : 'text-[#f6fcfe]'
                : 'text-[#eaf6fa] group-hover:text-[#ffffff]'
            }`}
          >
            {label}
          </span>
          {typeof badgeCount === 'number' && badgeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-[3px] bg-emerald-400 text-[#051810] font-mono-num text-[11px] font-extrabold leading-none">
              {badgeCount}
            </span>
          )}
        </div>
        {sublabel && (
          <span
            className={`mt-1 text-[10px] sm:text-[11px] font-semibold tracking-[0.12em] uppercase whitespace-nowrap landscape-compact:hidden ${
              isCyber ? 'text-[#89dceb]/90' : 'text-[#a8d4e4]/85'
            }`}
          >
            {sublabel}
          </span>
        )}
      </div>
    </button>
  );
};

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  realm,
  bestScore,
  coins,
  totalKills,
  mode,
  selectedMap,
  equippedWeapon,
  equippedOutfit,
  equippedGrenade,
  grenadeKey,
  isFullscreen,
  lowPowerMode,
  muted,
  authUser,
  authBusy,
  cloudSynced,
  dailyClaimable,
  dailyStreak,
  bounties,
  toastMessage,
  playerUniqueId,
  nearbyPlayersCount,
  pendingSocialRequests,
  musicEnabled,
  musicCustomCount,
  onToggleRealm,
  onToggleMute,
  onSelectMode,
  onSelectMap,
  onStart,
  onOpenMultiplayer,
  onOpenSocial,
  onOpenMusic,
  onOpenShop,
  onOpenControls,
  onToggleFullscreen,
  onGoogleSignIn,
  onGoogleSignOut,
  onClaimDailyChest,
  onClaimBounty,
}) => {
  const isCyber = realm === 'cyber';
  const visibleMaps = getRealmMaps(realm);
  const activeMap = getMapDef(selectedMap);
  const activeWeapon = getWeaponDef(equippedWeapon);
  const activeOutfit = getOutfitDef(equippedOutfit);
  const activeGrenade = getGrenadeDef(equippedGrenade);
  const [failedMaps, setFailedMaps] = useState<Record<string, boolean>>({});
  const [bountiesOpen, setBountiesOpen] = useState(false);
  const [biomesOpen, setBiomesOpen] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [copiedDrawerId, setCopiedDrawerId] = useState(false);

  const isPvpSelected = mode === 'pvp';
  const nextChestCoins = getDailyRewardCoins(dailyStreak + 1);
  const claimableBountiesCount = bounties.filter(
    (b) => !b.claimed && b.progress >= b.target
  ).length;

  const plateClass = isCyber ? 'cyber-plate' : 'obsidian-plate';
  const ctaClass = isCyber ? 'cyber-cta' : 'forge-cta';
  const btnClass = isCyber ? 'cyber-btn' : 'iron-btn';

  // Biome-aware misty moonlit Swordigo atmospheric sky gradient (transparent enough to let live game canvas glimmer behind)
  const skyGradient = isCyber
    ? 'radial-gradient(ellipse 68% 66% at 54% 52%, rgba(28, 114, 142, 0.56) 0%, rgba(12, 54, 78, 0.72) 52%, rgba(4, 18, 28, 0.88) 100%)'
    : selectedMap === 'fungal'
      ? 'radial-gradient(ellipse 68% 66% at 54% 52%, rgba(34, 124, 108, 0.58) 0%, rgba(16, 66, 62, 0.72) 52%, rgba(6, 24, 26, 0.88) 100%)'
      : selectedMap === 'basalt'
        ? 'radial-gradient(ellipse 68% 66% at 54% 52%, rgba(114, 62, 52, 0.58) 0%, rgba(46, 26, 30, 0.74) 52%, rgba(12, 10, 16, 0.88) 100%)'
        : selectedMap === 'christmas'
          ? 'radial-gradient(ellipse 68% 66% at 54% 52%, rgba(56, 134, 174, 0.6) 0%, rgba(22, 68, 102, 0.72) 52%, rgba(7, 22, 38, 0.88) 100%)'
          : 'radial-gradient(ellipse 68% 66% at 54% 52%, rgba(52, 136, 164, 0.62) 0%, rgba(22, 78, 102, 0.74) 52%, rgba(6, 26, 38, 0.88) 100%)';

  const heroBladeGlow = isCyber
    ? '#4ee4f8'
    : selectedMap === 'basalt'
      ? '#f5a248'
      : selectedMap === 'fungal'
        ? '#58e8b0'
        : '#76e0ff';

  const handlePrimaryLaunch = () => {
    if (mode === 'solo') {
      onStart();
    } else {
      onOpenMultiplayer(mode);
    }
  };

  return (
    <div
      data-testid="title-screen"
      data-realm={realm}
      data-map-theme={isPvpSelected ? 'pvp' : selectedMap}
      data-low-power={lowPowerMode ? 'true' : 'false'}
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-hidden select-none pointer-events-none"
    >
      {/* LAYER 1: Swordigo Misty Moonlit Cerulean Veil over Live Animated Game Canvas */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: skyGradient, transform: 'translate3d(0, 0, 0)' }}
        aria-hidden="true"
      />

      {/* LAYER 2: Iconic Foreground Silhouette Diorama (promoted to cached compositor layer for zero per-frame SVG raster cost) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full"
        style={{ transform: 'translate3d(0, 0, 0)' }}
        aria-hidden="true"
      >
        {/* Distant Soft Mist Halo in Open Center-Right Sky */}
        <ellipse cx="780" cy="430" rx="420" ry="260" fill="#74cde2" fillOpacity="0.1" />

        {/* Subtle Sky Dust & Distant Stars */}
        <g fill="#dcf4fc" fillOpacity="0.6">
          <circle cx="590" cy="145" r="2.2" />
          <circle cx="660" cy="215" r="1.6" />
          <circle cx="715" cy="96" r="1.8" />
          <circle cx="830" cy="168" r="2.1" />
          <circle cx="960" cy="128" r="1.8" />
          <circle cx="1068" cy="86" r="2.4" />
          <circle cx="645" cy="390" r="1.8" />
          <circle cx="745" cy="495" r="2.1" />
          <circle cx="882" cy="420" r="1.6" />
          <circle cx="510" cy="335" r="1.9" />
          <circle cx="482" cy="520" r="1.5" />
          <circle cx="945" cy="540" r="2" />
        </g>

        {/* Signature 4-Point Radiant Starlight Flares (echoing Swordigo's bright diagonal sparkles) */}
        <g>
          <circle cx="908" cy="236" r="34" fill="#9de4f8" fillOpacity="0.16" />
          <circle cx="908" cy="236" r="16" fill="#d8f6ff" fillOpacity="0.32" />
          <path d="M908 188 L912 232 L982 252 L911 240 L908 282 L904 240 L832 216 L904 232 Z" fill="#f4fdff" fillOpacity="0.92" />
        </g>
        <g>
          <circle cx="766" cy="604" r="24" fill="#9de4f8" fillOpacity="0.16" />
          <circle cx="766" cy="604" r="11" fill="#d8f6ff" fillOpacity="0.32" />
          <path d="M766 572 L769 601 L804 592 L769 607 L766 636 L763 607 L728 616 L763 601 Z" fill="#eefcff" fillOpacity="0.88" />
        </g>

        {/* LEFT ANCIENT GNARLED SILHOUETTE TREE (behind top-left title, matching Swordigo silhouette) */}
        <g fill="#03070c">
          {/* Massive Angular Fantasy Canopy */}
          <path d="M128 -10 L352 -10 L402 48 L482 32 L538 140 L544 308 L458 358 L278 356 L186 286 L92 212 L106 96 Z" />
          {/* Gnarled Leaning Tree Trunk & Low Side Bough */}
          <path d="M262 315 L368 318 L344 438 L398 468 L412 528 L354 558 L342 745 L248 758 L254 555 L278 422 Z" />
        </g>

        {/* LEFT FOREGROUND CLIFF HILL (anchor for bottom-left Music & Sound icons + Hero) */}
        <path
          d="M-20 718 C70 676, 178 672, 272 706 C332 722, 376 700, 446 704 C486 706, 524 720, 536 742 L536 910 L-20 910 Z"
          fill="#03070c"
        />
        {/* Silhouette Grass Blades on Left Cliff */}
        <path
          d="M142 688 L112 652 L162 678 L178 640 L196 680 L236 656 L216 694 Z M382 708 L368 676 L402 702 L422 670 L432 708 Z"
          fill="#03070c"
        />

        {/* LONE SILHOUETTED HERO STANDING ON CLIFF EDGE WITH GLOWING BLADE (iconic Swordigo focal silhouette!) */}
        <g transform="translate(428, 536)">
          {/* Layered Vector Blade Glow Aura (zero radialGradient repaint overhead) */}
          <ellipse cx="78" cy="186" rx="54" ry="20" transform="rotate(14 78 186)" fill={heroBladeGlow} fillOpacity="0.22" />
          <ellipse cx="78" cy="186" rx="38" ry="12" transform="rotate(14 78 186)" fill="#dff9ff" fillOpacity="0.34" />
          {/* Spiky-Haired Hooded Warrior Silhouette */}
          <path
            d="M36 0 L42 26 L56 14 L52 38 L66 34 L54 52 C64 58, 66 72, 58 84 L84 96 L72 108 L92 126 L76 128 L66 118 L70 154 L82 170 L66 176 L58 158 L48 160 L44 196 L28 196 L32 158 L14 176 L4 168 L22 142 L14 114 L2 108 L20 96 L8 76 L26 78 C20 66, 20 50, 26 38 L16 26 L30 30 L26 8 Z"
            fill="#03070c"
          />
          {/* Glowing Energy / Frost Sword Blade Held Low & Forward */}
          <path
            d="M44 168 L108 188 L116 196 L100 198 L40 180 Z"
            fill="#f2fdff"
            stroke={heroBladeGlow}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Subtle Floating Sparks off Blade Tip */}
          <circle cx="120" cy="196" r="2.6" fill="#f0fdff" />
          <circle cx="96" cy="176" r="1.8" fill={heroBladeGlow} />
        </g>

        {/* CENTER-BOTTOM CRAGGY RUINED STONE BLOCKS (framing bottom-center Cloud Sign-In) */}
        <path
          d="M524 910 L578 738 L742 764 L748 910 Z"
          fill="#03070c"
        />
        <path
          d="M816 910 L820 778 L966 774 L978 910 Z"
          fill="#03070c"
        />

        {/* RIGHT FLOATING JAGGED CRAG PLATFORM (iconic Swordigo silhouette under lower right ribbons!) */}
        <g fill="#03070c">
          <path d="M1002 680 L1106 664 L1254 674 L1242 746 L1194 794 L1176 764 L1158 834 L1132 764 L1106 894 L1084 786 L1052 802 L1026 742 Z" />
          {/* Grass Tufts on Floating Crag */}
          <path d="M1092 668 L1076 636 L1110 660 L1128 628 L1138 664 L1166 636 L1160 672 L1194 644 L1188 674 Z" />
        </g>
      </svg>

      {/* Secret Easter-Egg Hanging Ceiling Pull-Chain & Glowing Bulb */}
      <PullChainEasterEgg
        realm={realm}
        lowPowerMode={lowPowerMode}
        onToggleRealm={onToggleRealm}
      />

      {/* Reward / Cloud Sync Toast (positioned cleanly below ceiling pull-chain) */}
      {toastMessage && (
        <div
          className={`fixed top-32 left-1/2 -translate-x-1/2 z-50 animate-combo-pop px-4 py-2 rounded-[3px] text-xs sm:text-sm font-bold hud-text-shadow pointer-events-none ${
            isCyber
              ? 'bg-[#081520]/95 border border-[#38c6d9]/75 text-[#b8eef6]'
              : 'bg-[#091824]/95 border border-[#a8dff0]/75 text-[#eaf8fc]'
          }`}
        >
          {toastMessage}
        </div>
      )}

      {/* MAIN SWORDIGO TITLE STAGE */}
      <div className="relative z-10 flex-1 flex flex-col justify-between w-full h-full">
        {/* TOP-LEFT: Sculpted Silver-Ice Title + 2 Glossy Square Icon Buttons (exact Swordigo layout) */}
        <div className="flex items-start justify-between w-full px-5 sm:px-9 lg:px-12 pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-8 landscape-compact:pt-3">
          <div className="pointer-events-auto flex flex-col items-start max-w-[58vw]">
            {/* Sculpted Luminous Wordmark with Subtle Corner Starlight Glint */}
            <div className="relative inline-flex items-center">
              {/* Delicate 4-point starlight flare kissing top-left of H (just like Swordigo's S) */}
              <svg
                viewBox="0 0 48 48"
                className="pointer-events-none absolute -left-5 -top-3 w-11 h-11 opacity-90"
                aria-hidden="true"
              >
                <path
                  d="M24 2 L26.5 21.5 L46 24 L26.5 26.5 L24 46 L21.5 26.5 L2 24 L21.5 21.5 Z"
                  fill="#f2fcff"
                  fillOpacity="0.88"
                />
                <circle cx="24" cy="24" r="5" fill="#dff8ff" />
              </svg>
              <h1
                className={`font-display text-4xl sm:text-6xl lg:text-[72px] landscape-compact:text-3xl font-extrabold tracking-[0.06em] leading-none ${
                  isCyber ? 'legendary-title-cyber' : 'legendary-title-cavern'
                }`}
              >
                HOLLOWFLAME
              </h1>
            </div>

            {/* Quiet Unboxed Active Biome & Gold Readout */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase mt-1.5 hud-text-shadow text-[#cdebf5]/90">
              <span>{isPvpSelected ? 'Crimson Duel Pit' : activeMap.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-[#f4d98a]" data-testid="title-coins">
                {coins} Gold
              </span>
              {bestScore > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-[#d8eef6]/85">Best {bestScore}</span>
                </>
              )}
            </div>

            {/* Two Signature Beveled Square Icon Buttons Right Below Title (matching Swordigo's 2 square tiles) */}
            <div className="flex items-center gap-3.5 sm:gap-4 mt-4 sm:mt-5 landscape-compact:mt-2">
              {/* Square Button 1: AoE Radar & Friends */}
              <button
                type="button"
                data-testid="open-social-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSocial(pendingSocialRequests > 0 ? 'requests' : 'radar');
                }}
                aria-label="Open AoE Radar and Friends Network"
                title={
                  nearbyPlayersCount > 0
                    ? `AoE Radar & Friends (${nearbyPlayersCount} nearby)`
                    : 'AoE Radar & Friends'
                }
                className="swordigo-square-btn relative w-12 h-12 sm:w-14 sm:h-14 landscape-compact:w-10 landscape-compact:h-10 rounded-[11px] flex items-center justify-center text-[#effafd] cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 sm:w-7 sm:h-7 landscape-compact:w-5 landscape-compact:h-5 drop-shadow-[0_2px_4px_rgba(4,12,18,0.75)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="8.5" />
                  <circle cx="12" cy="12" r="4.2" strokeDasharray="3 2" />
                  <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                  <path d="M12 12L17.5 6.5" strokeLinecap="round" />
                </svg>
                {pendingSocialRequests > 0 ? (
                  <span
                    data-testid="social-pending-badge"
                    className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-[4px] bg-emerald-400 text-[#051810] font-mono-num text-[10px] font-extrabold flex items-center justify-center shadow-md"
                  >
                    {pendingSocialRequests}
                  </span>
                ) : nearbyPlayersCount > 0 ? (
                  <span className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-[3px] bg-[#071824] border border-[#8edef2]/65 font-mono-num text-[9px] font-bold text-[#c6f2fc] leading-none">
                    {nearbyPlayersCount}
                  </span>
                ) : null}
              </button>

              {/* Square Button 2: Daily Reward Chest */}
              <button
                type="button"
                data-testid="daily-chest-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClaimDailyChest();
                }}
                aria-label={
                  dailyClaimable
                    ? `Claim Daily Chest (+${nextChestCoins} gold)`
                    : `Daily Reward Streak Day ${Math.max(1, dailyStreak)}`
                }
                title={
                  dailyClaimable
                    ? `Claim Daily Chest (+${nextChestCoins}g)`
                    : `Daily Chest · Day ${Math.max(1, dailyStreak)}`
                }
                className={`swordigo-square-btn relative w-12 h-12 sm:w-14 sm:h-14 landscape-compact:w-10 landscape-compact:h-10 rounded-[11px] flex items-center justify-center cursor-pointer ${
                  dailyClaimable ? 'text-[#fde69e] border-[#f6d982]/85' : 'text-[#eaf7fc]'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 sm:w-7 sm:h-7 landscape-compact:w-5 landscape-compact:h-5 drop-shadow-[0_2px_4px_rgba(4,12,18,0.75)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <rect x="3" y="8" width="18" height="12" rx="1.5" />
                  <path d="M3 12h18M12 8v12M8 8c0-2 1.5-3 4-3s4 1 4 3" />
                </svg>
                {dailyClaimable && (
                  <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-[4px] bg-[#f0b438] text-[#140d04] font-mono-num text-[9px] font-extrabold leading-none shadow-md">
                    +{nextChestCoins}g
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT-EDGE STACKED SLANTED SWORDIGO BLADE RIBBONS (flush right, centered vertically) */}
        <div
          className="fixed right-0 top-1/2 -translate-y-1/2 z-20 flex flex-col items-end gap-3.5 sm:gap-5 landscape-compact:gap-2 pointer-events-auto"
          style={{ paddingRight: 'env(safe-area-inset-right)' }}
        >
          {/* Quiet Unboxed Inline Mode Selector directly above Start blade */}
          <div className="flex items-center gap-4 pr-5 sm:pr-7 pb-0.5">
            {(
              [
                { id: 'solo', label: isCyber ? 'Solo Raid' : 'Solo' },
                { id: 'coop', label: 'Co-Op' },
                { id: 'pvp', label: 'PvP Duel' },
              ] as const
            ).map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`mode-btn-${m.id}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectMode(m.id);
                  }}
                  className={`relative pb-1 font-display text-xs sm:text-[13px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer hud-text-shadow whitespace-nowrap ${
                    active
                      ? m.id === 'pvp'
                        ? 'text-rose-300'
                        : isCyber
                          ? 'text-[#92ecfa]'
                          : 'text-[#f2fcfe]'
                      : 'text-[#b4d6e2]/70 hover:text-[#eef9fc]'
                  }`}
                >
                  {m.label}
                  {active && (
                    <span
                      className="absolute left-0 right-0 bottom-0 h-[2px]"
                      style={{
                        backgroundColor:
                          m.id === 'pvp' ? '#f47272' : isCyber ? '#4ee4f8' : '#e6f8fd',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Ribbon 1: Start */}
          <SwordigoRibbonButton
            label={
              mode === 'solo' ? 'Start' : mode === 'coop' ? 'Start Co-Op' : 'Start PvP'
            }
            widthClass="w-[248px] sm:w-[310px] lg:w-[348px]"
            isCyber={isCyber}
            primary
            dataStart
            onClick={handlePrimaryLaunch}
          />

          {/* Ribbon 2: Bounties (widest blade, mirroring Achievements in Swordigo) */}
          <SwordigoRibbonButton
            label="Bounties"
            badgeCount={claimableBountiesCount}
            widthClass="w-[276px] sm:w-[356px] lg:w-[404px]"
            isCyber={isCyber}
            testId="toggle-bounties-btn"
            onClick={() => {
              setBiomesOpen(false);
              setBountiesOpen((prev) => !prev);
            }}
          />

          {/* Ribbon 3: Armory (mirroring Offers in Swordigo) */}
          <SwordigoRibbonButton
            label={isCyber ? 'Tech Armory' : 'Armory'}
            widthClass="w-[258px] sm:w-[322px] lg:w-[366px]"
            isCyber={isCyber}
            testId="open-armory-btn"
            onClick={onOpenShop}
          />

          {/* Ribbon 4: Biomes (mirroring Credits in Swordigo — opens themed-border map cards) */}
          <SwordigoRibbonButton
            label={isCyber ? 'Sector Map' : 'Biomes'}
            sublabel={activeMap.name}
            widthClass="w-[240px] sm:w-[298px] lg:w-[336px]"
            isCyber={isCyber}
            testId="toggle-biomes-btn"
            onClick={() => {
              setBountiesOpen(false);
              setBiomesOpen((prev) => !prev);
            }}
          />
        </div>

        {/* BOTTOM BAR: Matching Swordigo's Exact 3-Point Bottom Edge */}
        <footer className="relative z-10 w-full flex flex-wrap items-end justify-between gap-3 px-5 sm:px-9 lg:px-12 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6 landscape-compact:pb-2.5">
          {/* BOTTOM-LEFT: Unboxed Bold White Music Note, Speaker & Fullscreen Icons over Silhouette Hill */}
          <div className="pointer-events-auto flex items-center gap-5 sm:gap-6">
            {/* Music Note Icon (opens Soft Piano & Custom MP3 Player) */}
            <button
              type="button"
              data-testid="open-music-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMusic();
              }}
              aria-label="Open Background Music and MP3 Player"
              title={
                musicCustomCount > 0
                  ? `Background Music (${musicCustomCount} custom MP3)`
                  : 'Background Soft Piano & Custom MP3'
              }
              className={`relative w-11 h-11 flex items-center justify-center cursor-pointer transition-transform duration-150 hover:scale-110 active:scale-95 bg-transparent border-0 p-0 ${
                musicEnabled ? 'text-[#f2fbfe]' : 'text-[#8aaab8]/65'
              }`}
            >
              <svg
                viewBox="0 0 32 32"
                className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_2px_6px_rgba(2,8,14,0.9)]"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 6.5 L26 4 L26 22.5 C26 25 23.6 26.8 21 26.8 C18.5 26.8 16.8 25.1 16.8 23.1 C16.8 21.1 18.6 19.5 21.2 19.5 C22 19.5 22.7 19.6 23.2 19.9 L23.2 9.4 L14.8 11 L14.8 24.5 C14.8 27 12.4 28.8 9.8 28.8 C7.3 28.8 5.6 27.1 5.6 25.1 C5.6 23.1 7.4 21.5 10 21.5 C10.8 21.5 11.5 21.6 12 21.9 Z" />
                {!musicEnabled && (
                  <line x1="4" y1="28" x2="28" y2="4" stroke="#f2fbfe" strokeWidth="2.8" strokeLinecap="round" />
                )}
              </svg>
              {musicCustomCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 py-0.5 rounded-[3px] bg-[#38c6d9] text-[#04141c] font-mono-num text-[9px] font-extrabold leading-none">
                  {musicCustomCount}
                </span>
              )}
            </button>

            {/* Speaker Icon (direct SFX Mute Toggle, matching Swordigo's bottom-left speaker) */}
            <button
              type="button"
              data-testid="title-mute-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              aria-pressed={muted}
              title={muted ? 'Sound FX Muted — Click to Unmute' : 'Mute Sound FX'}
              className={`w-11 h-11 flex items-center justify-center cursor-pointer transition-transform duration-150 hover:scale-110 active:scale-95 bg-transparent border-0 p-0 ${
                muted ? 'text-[#8aaab8]/65' : 'text-[#f2fbfe]'
              }`}
            >
              <svg
                viewBox="0 0 32 32"
                className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_2px_6px_rgba(2,8,14,0.9)]"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M5 12.5 L11.5 12.5 L18.5 6.5 L18.5 25.5 L11.5 19.5 L5 19.5 Z" />
                {muted ? (
                  <path
                    d="M22 11.5 L29 20.5 M29 11.5 L22 20.5"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                ) : (
                  <>
                    <path d="M22 12 L27 9" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M22.5 16 L28.5 16" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M22 20 L27 23" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </button>

            {/* Fullscreen Icon */}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              aria-pressed={isFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="w-10 h-10 flex items-center justify-center text-[#d8eef6]/85 hover:text-[#ffffff] cursor-pointer transition-transform duration-150 hover:scale-110 active:scale-95 bg-transparent border-0 p-0"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-6 h-6 drop-shadow-[0_2px_6px_rgba(2,8,14,0.9)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                {isFullscreen ? (
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </svg>
            </button>
          </div>

          {/* BOTTOM-CENTER: Exact Swordigo Cloud Sync Prompt + Warm Coral Sign-In Button */}
          <div className="pointer-events-auto flex items-center gap-3 sm:gap-4 mx-auto">
            {authUser ? (
              <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-[4px] bg-[#071520]/88 border border-[#96d8ec]/45">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-[3px] border border-sky-200/50"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-[3px] bg-sky-500/25 border border-sky-300/50 flex items-center justify-center text-[10px] font-bold text-sky-100">
                    {authUser.displayName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="text-xs sm:text-sm font-semibold text-[#eaf7fc] max-w-[140px] truncate">
                  {authUser.displayName}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  {cloudSynced ? 'Cloud Synced' : 'Syncing'}
                </span>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="text-xs text-[#a8ccd8] hover:text-rose-300 font-semibold cursor-pointer ml-1"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <>
                <span className="hidden md:inline text-xs sm:text-[13px] font-semibold leading-tight text-[#d6edf5]/92 hud-text-shadow text-right max-w-[205px]">
                  Earn bounties and enable cloud sync:
                </span>
                <button
                  type="button"
                  data-testid="google-signin-btn"
                  disabled={authBusy}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onGoogleSignIn();
                  }}
                  className="swordigo-signin-btn h-10 sm:h-11 px-4 sm:px-5 rounded-[4px] flex items-center gap-2.5 text-sm font-bold cursor-pointer whitespace-nowrap"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5 shrink-0"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M6.5 7C4.5 7 3 8.8 2.6 11.2L2 15.6C1.8 17.2 3 18.5 4.4 18.5C5.4 18.5 6.3 17.9 6.9 16.9L8.2 15H15.8L17.1 16.9C17.7 17.9 18.6 18.5 19.6 18.5C21 18.5 22.2 17.2 22 15.6L21.4 11.2C21 8.8 19.5 7 17.5 7H6.5ZM7.5 10H9V11.5H10.5V13H9V14.5H7.5V13H6V11.5H7.5V10ZM15.5 10.2C16.1 10.2 16.5 10.6 16.5 11.2C16.5 11.8 16.1 12.2 15.5 12.2C14.9 12.2 14.5 11.8 14.5 11.2C14.5 10.6 14.9 10.2 15.5 10.2ZM17.8 12.2C18.4 12.2 18.8 12.6 18.8 13.2C18.8 13.8 18.4 14.2 17.8 14.2C17.2 14.2 16.8 13.8 16.8 13.2C16.8 12.6 17.2 12.2 17.8 12.2Z" />
                  </svg>
                  <span>{authBusy ? 'Syncing...' : 'Sign in'}</span>
                </button>
              </>
            )}
          </div>

          {/* BOTTOM-RIGHT: Clean Subtle Text Link (matching Privacy Policy corner placement in Swordigo) */}
          <div className="pointer-events-auto flex items-center gap-3.5">
            <PWAInstallButton variant="title" />
            <button
              type="button"
              data-testid="open-controls-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenControls();
              }}
              aria-label="Controls and display settings"
              className="text-xs sm:text-sm font-semibold tracking-wide text-[#d4ecf5]/85 hover:text-[#ffffff] underline-offset-4 hover:underline cursor-pointer hud-text-shadow whitespace-nowrap bg-transparent border-0 p-1"
            >
              Controls &amp; Keys
            </button>
          </div>
        </footer>
      </div>

      {/* BIOME / MAP SELECTION MODAL (Distinct Themed-Border Map Cards opened via Biomes Blade Ribbon) */}
      {biomesOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#040c14]/78 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Select Expedition Biome"
          onClick={() => setBiomesOpen(false)}
        >
          <div
            data-testid="biomes-modal"
            onClick={(e) => e.stopPropagation()}
            className={`${isCyber ? 'cyber-panel' : 'cave-panel'} w-full max-w-4xl rounded-[6px] p-5 sm:p-6`}
          >
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-sky-200/18">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#eef9fd]">
                  {isCyber
                    ? 'Extreme Sector · Modern Tech Operations'
                    : isPvpSelected
                      ? 'Select Arena Theme'
                      : 'Select Expedition Biome'}
                </h2>
                <p className="text-xs text-[#a8d2e2] mt-0.5">
                  {isCyber
                    ? `WASD Move · SPACE Fire · ${formatKeyBindLabel(grenadeKey)} Grenade · B Armory`
                    : 'Choose your subterranean cavern biome. Higher risk yields richer gold.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close biome selector"
                onClick={() => setBiomesOpen(false)}
                className={`${btnClass} w-9 h-9 rounded-[4px] flex items-center justify-center text-[#d8eef6] hover:text-white cursor-pointer shrink-0`}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {isCyber ? (
              <div className="grid grid-cols-1">
                {visibleMaps.map((m) => {
                  const imgBroken = Boolean(failedMaps[m.id]);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`map-card-${m.id}`}
                      data-selected="true"
                      aria-pressed={true}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectMap(m.id);
                        setBiomesOpen(false);
                      }}
                      className="group relative overflow-hidden rounded-[4px] text-left cursor-pointer map-border-cyber_citadel h-[130px] sm:h-[146px] transition-transform duration-150"
                      style={{ backgroundColor: m.floorBase }}
                    >
                      <MapCardThemeOrnament map={m} active={true} />
                      {!imgBroken && (
                        <img
                          src={m.previewImage}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => setFailedMaps((prev) => ({ ...prev, [m.id]: true }))}
                          className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      )}
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(92deg, rgba(6,10,17,0.92) 0%, rgba(6,10,17,0.64) 48%, rgba(6,10,17,0.34) 100%)',
                        }}
                      />
                      <div className="relative z-10 h-full flex items-center justify-between gap-4 px-5 sm:px-6 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.2em] hud-text-shadow">
                            <span className="text-[#e89c31]">EXTREME DIFFICULTY</span>
                            <span className="text-[#38c6d9]">·</span>
                            <span className="font-mono-num text-[#8adceb]">2.35x Threat</span>
                            <span className="text-[#38c6d9]">·</span>
                            <span className="font-mono-num text-[#f1cf7a]">3x Gold</span>
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-extrabold text-[#dff6fa] mt-1 hud-text-shadow truncate">
                            {m.name}
                          </div>
                          <div className="text-xs text-stone-300/90 mt-1 hud-text-shadow">
                            {m.enemyRoster.map((e) => ENEMY_PLURAL[e] ?? e).join(' · ')}
                          </div>
                        </div>
                        <div className="hidden sm:flex flex-col items-end text-right shrink-0 hud-text-shadow">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#7ad8e6]">
                            Active Ordnance
                          </span>
                          <span className="text-sm font-bold text-stone-100 mt-0.5">
                            {activeWeapon.name}
                          </span>
                          <span className="text-xs font-mono-num text-[#e89c31] mt-0.5">
                            [{formatKeyBindLabel(grenadeKey)}] {activeGrenade.name}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {visibleMaps.map((m) => {
                  const active = m.id === selectedMap;
                  const imgBroken = Boolean(failedMaps[m.id]);
                  const borderClass = `map-border-${m.id}`;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`map-card-${m.id}`}
                      data-selected={active ? 'true' : 'false'}
                      aria-pressed={active}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectMap(m.id);
                        setBiomesOpen(false);
                      }}
                      className={`group relative overflow-hidden rounded-[4px] text-left cursor-pointer transition-transform duration-150 h-[126px] sm:h-[144px] ${borderClass} ${
                        active ? 'scale-[1.02]' : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: m.floorBase }}
                    >
                      <MapCardThemeOrnament map={m} active={active} />
                      {!imgBroken ? (
                        <img
                          src={m.previewImage}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedMaps((prev) => ({ ...prev, [m.id]: true }))
                          }
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className="absolute inset-0"
                          style={{
                            background: `radial-gradient(circle at 60% 35%, ${m.accentHex}33, ${m.wallFill} 80%)`,
                          }}
                        />
                      )}
                      <div
                        className="absolute inset-0"
                        style={{
                          background: active
                            ? 'linear-gradient(180deg, rgba(6,14,22,0.08) 0%, rgba(6,14,22,0.44) 50%, rgba(6,14,22,0.92) 100%)'
                            : 'linear-gradient(180deg, rgba(6,14,22,0.28) 0%, rgba(6,14,22,0.62) 50%, rgba(6,14,22,0.94) 100%)',
                        }}
                      />
                      <div className="relative z-10 h-full flex flex-col justify-between p-3">
                        <div className="flex items-center justify-between gap-1 text-[11px] font-bold leading-none hud-text-shadow">
                          <span style={{ color: m.accentHex }}>{m.difficultyLabel}</span>
                          <span className="font-mono-num text-[#f1cf7a]">
                            {m.coinMultiplier.toFixed(m.coinMultiplier % 1 === 0 ? 0 : 2)}x Gold
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-extrabold leading-tight truncate hud-text-shadow text-[#f2fbfe]">
                            {m.name}
                          </div>
                          <div className="text-[11px] text-[#cce6f0]/88 truncate mt-0.5 hud-text-shadow">
                            {m.enemyRoster
                              .map((e) => ENEMY_PLURAL[e] ?? e.charAt(0).toUpperCase() + e.slice(1) + 's')
                              .join(' · ')}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOUNTIES & ACHIEVEMENTS MODAL (opened via Bounties Blade Ribbon) */}
      {bountiesOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#040c14]/78 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Expedition Bounties and Achievements"
          onClick={() => setBountiesOpen(false)}
        >
          <div
            data-testid="bounties-panel"
            onClick={(e) => e.stopPropagation()}
            className={`${isCyber ? 'cyber-panel' : 'cave-panel'} w-full max-w-2xl rounded-[6px] p-5 sm:p-6`}
          >
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-sky-200/18">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#eef9fd]">
                  Bounties &amp; Achievements
                </h2>
                <p className="text-xs text-[#a8d2e2] mt-0.5">
                  Complete combat contracts to earn extra gold for rare weapons and armor.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bounties"
                onClick={() => setBountiesOpen(false)}
                className={`${btnClass} w-9 h-9 rounded-[4px] flex items-center justify-center text-[#d8eef6] hover:text-white cursor-pointer shrink-0`}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {bounties.map((b) => {
                const pct = Math.min(100, Math.round((b.progress / Math.max(1, b.target)) * 100));
                const ready = !b.claimed && b.progress >= b.target;
                return (
                  <div
                    key={b.id}
                    className={`rounded-[4px] p-3 border flex flex-col justify-between gap-3 ${
                      ready
                        ? 'bg-emerald-950/45 border-emerald-400/65'
                        : 'bg-[#07131e]/90 border-sky-200/16'
                    }`}
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-[#eef9fd] leading-snug">
                        {b.title}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-[#a6cede] mt-2">
                        <span>
                          {Math.min(b.progress, b.target)}/{b.target}
                        </span>
                        <span className="text-[#f4d98a]">+{b.rewardCoins}g</span>
                      </div>
                      <div className="h-1.5 rounded-[1px] bg-[#040a10] mt-1.5 overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: ready ? '#34d399' : isCyber ? '#38c6d9' : '#7fd4ee',
                          }}
                        />
                      </div>
                    </div>

                    {ready ? (
                      <button
                        type="button"
                        onClick={() => onClaimBounty(b.id)}
                        className={`${ctaClass} w-full py-2 rounded-[3px] text-xs font-bold uppercase cursor-pointer`}
                      >
                        Claim +{b.rewardCoins}g
                      </button>
                    ) : (
                      <div className="text-[11px] uppercase tracking-wider font-bold text-[#89b2c4]">
                        {b.claimed ? 'Claimed' : 'In Progress'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Click-outside backdrop when Active Loadout Side Panel is expanded */}
      {loadoutOpen && (
        <div
          data-testid="loadout-drawer-backdrop"
          onClick={() => setLoadoutOpen(false)}
          className="fixed inset-0 z-30 bg-[#040c14]/60 cursor-pointer pointer-events-auto"
          aria-hidden="true"
        />
      )}

      {/* Collapsible Left-Edge Active Loadout Side Panel (stays tucked cleanly away from right Swordigo ribbons) */}
      <div
        className="fixed left-0 top-[56%] -translate-y-1/2 z-40 flex items-center pointer-events-none"
        style={{ paddingLeft: 'env(safe-area-inset-left)' }}
      >
        {/* Sliding Drawer Content (expands smoothly from left edge) */}
        <aside
          id="lobby-loadout-drawer"
          data-testid="lobby-loadout-drawer"
          data-open={loadoutOpen ? 'true' : 'false'}
          aria-hidden={!loadoutOpen}
          className={`pointer-events-auto overflow-hidden transition-[width,opacity] duration-200 ease-out ${
            loadoutOpen ? 'w-[min(308px,82vw)] opacity-100' : 'w-0 opacity-0 pointer-events-none'
          }`}
        >
          <div
            className={`w-[min(308px,82vw)] flex flex-col gap-2.5 p-3.5 sm:p-4 rounded-r-[4px] border-l-0 ${
              isCyber ? 'cyber-panel' : 'cave-panel'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-200/16">
              <div className="min-w-0">
                <div
                  className={`font-display text-sm font-bold uppercase tracking-[0.14em] leading-tight ${
                    isCyber ? 'text-[#9ee0ec]' : 'text-[#eaf8fc]'
                  }`}
                >
                  Active Loadout
                </div>
                <div className="text-[11px] text-[#a8d2e2] truncate mt-0.5">
                  {activeWeapon.killEffectLabel}
                </div>
              </div>
              <button
                type="button"
                data-testid="close-loadout-drawer-btn"
                aria-label="Close Active Loadout"
                onClick={() => setLoadoutOpen(false)}
                className={`${btnClass} w-8 h-8 rounded-[3px] flex items-center justify-center text-[#d8eef6] hover:text-white cursor-pointer shrink-0`}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] bg-[#06121d]/85 border border-sky-200/14 min-w-0">
                <WeaponArt weapon={activeWeapon} className="w-9 h-9 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-widest text-[#94bfcf]">
                    {isCyber ? 'Firearm' : 'Weapon'}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#eef9fd] truncate">
                    {activeWeapon.name}
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#f4d98a] shrink-0">
                  {activeWeapon.damage} DMG
                </span>
              </div>

              <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] bg-[#06121d]/85 border border-sky-200/14 min-w-0">
                <OutfitArt outfit={activeOutfit} className="w-9 h-9 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-widest text-[#94bfcf]">
                    {isCyber ? 'Exo-Suit' : 'Skin'}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#eef9fd] truncate">
                    {activeOutfit.name}
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-rose-300 shrink-0">
                  {activeOutfit.maxHp} HP
                </span>
              </div>

              {isCyber && (
                <div className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[3px] bg-[#081a28]/88 border border-[#38c6d9]/40">
                  <div className="flex items-center gap-2 min-w-0">
                    <GrenadeArt grenade={activeGrenade} className="w-8 h-8 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-widest text-[#7ad8e6]/85">
                        Grenade
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[#dff6fa] truncate">
                        {activeGrenade.name}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-[2px] bg-[#05101a] border border-[#38c6d9]/50 font-mono-num text-xs font-bold text-[#9ee0ec] shrink-0">
                    Key {formatKeyBindLabel(grenadeKey)}
                  </span>
                </div>
              )}
            </div>

            {/* Player Unique ID Strip inside Loadout Drawer */}
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[3px] bg-[#06121d]/85 border border-sky-200/14">
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-widest text-[#94bfcf]">
                  Unique Player ID
                </div>
                <div
                  data-testid="drawer-unique-id"
                  className={`font-mono-num text-xs font-bold tracking-wider truncate ${
                    isCyber ? 'text-[#7ad8e6]' : 'text-[#bcecf9]'
                  }`}
                >
                  {playerUniqueId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(playerUniqueId).catch(() => {});
                  setCopiedDrawerId(true);
                  window.setTimeout(() => setCopiedDrawerId(false), 1600);
                }}
                className={`${btnClass} px-2 py-1 rounded-[3px] text-[10px] font-bold uppercase text-[#dff4fa] hover:text-white cursor-pointer shrink-0`}
              >
                {copiedDrawerId ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="grid grid-cols-2 divide-x divide-sky-200/15 pt-2 border-t border-sky-200/15">
              <div className="pr-3">
                <div className="text-[10px] uppercase tracking-widest text-[#94bfcf]">Best Record</div>
                <div className="font-mono-num text-base font-bold text-[#f4d98a]">{bestScore}</div>
              </div>
              <div className="pl-3">
                <div className="text-[10px] uppercase tracking-widest text-[#94bfcf]">Career Slain</div>
                <div className="font-mono-num text-base font-bold text-rose-300">{totalKills}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setLoadoutOpen(false);
                onOpenShop();
              }}
              className={`${ctaClass} w-full py-2 rounded-[3px] font-display text-xs font-bold uppercase tracking-[0.12em] cursor-pointer`}
            >
              {isCyber ? 'Customize in Tech Armory' : 'Customize in Armory'}
            </button>
          </div>
        </aside>

        {/* Tucked Left-Edge Pull Tab */}
        <button
          type="button"
          data-testid="loadout-side-tab"
          aria-expanded={loadoutOpen}
          aria-controls="lobby-loadout-drawer"
          aria-label={loadoutOpen ? 'Close Active Loadout panel' : 'Open Active Loadout panel'}
          onClick={(e) => {
            e.currentTarget.blur();
            setLoadoutOpen((prev) => !prev);
          }}
          className={`pointer-events-auto flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-r-[4px] border-l-0 cursor-pointer transition-colors ${plateClass} ${
            isCyber
              ? 'text-[#9ee0ec] hover:text-[#e6fbff]'
              : 'text-[#d8f1fa] hover:text-[#ffffff]'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
              loadoutOpen ? 'rotate-180' : ''
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            aria-hidden="true"
          >
            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <WeaponArt weapon={activeWeapon} className="w-5 h-5 shrink-0" />
          <span
            className="font-display text-[10px] font-bold uppercase tracking-[0.18em] leading-none"
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
          >
            Loadout
          </span>
        </button>
      </div>
    </div>
  );
};
