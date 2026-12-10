import React from 'react';
import { POTION_DEFS } from '../game/catalog';
import type { GrenadeDef, OutfitDef, PotionKind, WeaponDef } from '../game/types';

export const WeaponArt: React.FC<{ weapon: WeaponDef; className?: string }> = ({
  weapon,
  className = 'w-12 h-12',
}) => {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Subtle Forge / Tech Halo */}
      <circle cx="32" cy="32" r="26" fill={weapon.gemColor} fillOpacity="0.15" />

      {weapon.style === 'pickblade' && (
        <g>
          <path d="M12 52 L24 40" stroke={weapon.hiltColor} strokeWidth="5" strokeLinecap="round" />
          <path d="M18 34 L30 46" stroke="#d6b287" strokeWidth="4.5" strokeLinecap="round" />
          <path
            d="M25 39 L48 11 L54 10 L53 16 L29 43 Z"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M31 33 L49 15" stroke={weapon.bladeEdgeColor} strokeWidth="1.4" />
          <circle cx="24" cy="40" r="3.4" fill={weapon.gemColor} stroke="#fef08a" strokeWidth="1" />
        </g>
      )}

      {weapon.style === 'crystal_twin' && (
        <g>
          <path d="M11 53 L23 41" stroke={weapon.hiltColor} strokeWidth="5" strokeLinecap="round" />
          <path d="M17 34 L30 47" stroke="#bae6fd" strokeWidth="4" strokeLinecap="round" />
          <polygon
            points="23,39 36,16 55,9 48,28 29,43"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polygon points="31,31 40,18 51,13 44,24" fill="#e0f2fe" fillOpacity="0.65" />
          <polygon points="24,40 28,36 24,32 20,36" fill={weapon.gemColor} />
        </g>
      )}

      {weapon.style === 'halberd' && (
        <g>
          <path d="M10 54 L49 15" stroke={weapon.hiltColor} strokeWidth="4.5" strokeLinecap="round" />
          <polygon points="44,11 56,8 53,20" fill={weapon.bladeEdgeColor} />
          <path
            d="M34 22 C44 18, 56 26, 48 40 C42 36, 38 30, 31 28 Z"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.7"
          />
          <path d="M37 25 C43 24, 48 29, 45 35" stroke="#fef08a" strokeWidth="1.5" fill="none" />
          <circle cx="34" cy="30" r="3" fill={weapon.gemColor} />
        </g>
      )}

      {weapon.style === 'candy_scythe' && (
        <g>
          <path d="M11 54 L44 20" stroke="#15803d" strokeWidth="4.5" strokeLinecap="round" />
          <path
            d="M39 18 C52 10, 61 24, 48 44 C49 32, 43 24, 34 24 Z"
            fill="#ef4444"
            stroke="#ffffff"
            strokeWidth="2"
          />
          <path d="M43 17 L49 23 M47 24 L53 30 M47 32 L51 37" stroke="#ffffff" strokeWidth="2.4" />
          <circle cx="38" cy="24" r="4" fill="#facc15" stroke="#fef08a" strokeWidth="1.2" />
          <circle cx="33" cy="21" r="2.2" fill="#22c55e" />
          <circle cx="35" cy="28" r="2.2" fill="#22c55e" />
        </g>
      )}

      {weapon.style === 'greatsword' && (
        <g>
          <path d="M10 54 L23 41" stroke="#3b0764" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M15 32 L32 49" stroke="#c084fc" strokeWidth="4.5" strokeLinecap="round" />
          <polygon
            points="23,37 31,26 35,27 41,17 45,18 55,9 46,24 42,24 36,34 32,33 27,41"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M28 36 L50 14" stroke="#e9d5ff" strokeWidth="1.5" />
          <polygon points="23,41 27,37 23,33 19,37" fill="#e879f9" />
        </g>
      )}

      {weapon.style === 'katana' && (
        <g>
          <path d="M11 53 L22 42" stroke="#14532d" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M13 51 L15 49 M17 47 L19 45" stroke="#4ade80" strokeWidth="1.8" />
          <ellipse cx="23" cy="41" rx="5.5" ry="2.4" transform="rotate(45 23 41)" fill="#facc15" />
          <path
            d="M24 39 Q36 22 55 10 L53 16 Q38 28 27 42 Z"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.5"
          />
          <circle cx="49" cy="19" r="2" fill="#a3e635" />
          <circle cx="42" cy="27" r="1.6" fill="#4ade80" />
        </g>
      )}

      {weapon.style === 'frost_blade' && (
        <g>
          <path d="M11 53 L23 41" stroke="#1e3a8a" strokeWidth="5" strokeLinecap="round" />
          <polygon
            points="23,41 16,32 23,36 28,28 27,37 36,41 27,43 23,50 22,42"
            fill="#fde047"
            stroke="#fef9c3"
            strokeWidth="1"
          />
          <polygon
            points="25,36 33,24 38,24 44,14 55,9 50,20 40,26 40,31 28,39"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M29 35 L51 13" stroke="#ffffff" strokeWidth="1.6" />
        </g>
      )}

      {weapon.style === 'dragon_scythe' && (
        <g>
          <path d="M10 55 L44 21" stroke="#292524" strokeWidth="4.6" strokeLinecap="round" />
          <path d="M16 49 L22 43 M28 37 L34 31" stroke="#fbbf24" strokeWidth="2" />
          <path
            d="M38 19 C54 8, 63 26, 46 49 C50 34, 44 26, 33 25 Z"
            fill={weapon.bladeColor}
            stroke={weapon.bladeEdgeColor}
            strokeWidth="1.8"
          />
          <path d="M41 21 C50 18, 54 27, 48 39" stroke="#fbbf24" strokeWidth="1.6" fill="none" />
          <circle cx="38" cy="23" r="3.6" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.1" />
        </g>
      )}

      {/* === MODERN TECH GUNS & BLASTERS === */}
      {weapon.style === 'pulse_pistol' && (
        <g>
          {/* VX-9 Pulse Sidearm */}
          <path d="M16 48 L22 33 L29 33 L24 49 Z" fill="#1e293b" stroke="#64748b" strokeWidth="1.4" />
          <rect x="17" y="21" width="33" height="12" rx="2.5" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.6" />
          <rect x="23" y="24.5" width="20" height="4" rx="1" fill="#22d3ee" />
          <rect x="49" y="23" width="6" height="6" rx="1" fill="#67e8f9" />
          <circle cx="57" cy="26" r="2.2" fill="#ecfeff" />
        </g>
      )}

      {weapon.style === 'plasma_carbine' && (
        <g>
          {/* Nova Plasma Carbine */}
          <path d="M8 38 L18 32 L18 42 L8 44 Z" fill="#0f172a" stroke="#475569" strokeWidth="1.4" />
          <rect x="17" y="24" width="35" height="11" rx="2" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.6" />
          <rect x="26" y="19" width="12" height="5" rx="1" fill="#0c4a6e" stroke="#7dd3fc" strokeWidth="1.2" />
          <path d="M27 35 L25 46 L31 46 L33 35 Z" fill="#0369a1" stroke="#38bdf8" strokeWidth="1.2" />
          <rect x="24" y="27.5" width="22" height="3.5" rx="1" fill="#38bdf8" />
          <rect x="52" y="26" width="7" height="5" rx="1" fill="#bae6fd" />
        </g>
      )}

      {weapon.style === 'scatter_blaster' && (
        <g>
          {/* Vortex Scattergun */}
          <path d="M9 44 L19 34 L25 38 L15 49 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.4" />
          <rect x="18" y="22" width="34" height="14" rx="2.5" fill="#1e293b" stroke="#f97316" strokeWidth="1.7" />
          <rect x="24" y="34" width="18" height="6" rx="1.5" fill="#c2410c" stroke="#fdba74" strokeWidth="1.2" />
          <rect x="50" y="23" width="7" height="5" rx="1" fill="#fb923c" />
          <rect x="50" y="30" width="7" height="5" rx="1" fill="#fb923c" />
          <circle cx="31" cy="29" r="3" fill="#fde047" />
        </g>
      )}

      {weapon.style === 'arc_railgun' && (
        <g>
          {/* Volt-7 Arc Railgun */}
          <path d="M7 39 L16 33 L16 42 L7 44 Z" fill="#1e1b4b" stroke="#818cf8" strokeWidth="1.3" />
          <rect x="15" y="25" width="16" height="12" rx="2" fill="#0f172a" stroke="#6366f1" strokeWidth="1.6" />
          <rect x="30" y="21" width="28" height="4.5" rx="1" fill="#312e81" stroke="#a5b4fc" strokeWidth="1.3" />
          <rect x="30" y="34" width="28" height="4.5" rx="1" fill="#312e81" stroke="#a5b4fc" strokeWidth="1.3" />
          <path d="M31 29.5 L40 27 L45 31.5 L57 29.5" fill="none" stroke="#e0e7ff" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="23" cy="31" r="3" fill="#818cf8" />
        </g>
      )}

      {weapon.style === 'cryo_cannon' && (
        <g>
          {/* Cryo-Flux Blaster */}
          <path d="M10 43 L19 35 L24 39 L15 47 Z" fill="#083344" stroke="#22d3ee" strokeWidth="1.3" />
          <rect x="18" y="23" width="32" height="13" rx="3" fill="#0f172a" stroke="#67e8f9" strokeWidth="1.7" />
          <rect x="26" y="17" width="16" height="7" rx="3" fill="#06b6d4" stroke="#ecfeff" strokeWidth="1.4" />
          <polygon points="50,22 59,29.5 50,37" fill="#67e8f9" stroke="#ffffff" strokeWidth="1.3" />
          <line x1="24" y1="29.5" x2="45" y2="29.5" stroke="#cffafe" strokeWidth="2.4" />
        </g>
      )}

      {weapon.style === 'hyper_minigun' && (
        <g>
          {/* Helios Hyper-Blaster Rotary Cannon */}
          <rect x="10" y="23" width="20" height="17" rx="3" fill="#1e1b4b" stroke="#e879f9" strokeWidth="1.7" />
          <rect x="15" y="38" width="11" height="10" rx="2" fill="#4c1d95" stroke="#f59e0b" strokeWidth="1.4" />
          <rect x="30" y="22" width="26" height="4" rx="1" fill="#334155" stroke="#e879f9" strokeWidth="1.1" />
          <rect x="30" y="29" width="28" height="4" rx="1" fill="#475569" stroke="#f59e0b" strokeWidth="1.2" />
          <rect x="30" y="36" width="26" height="4" rx="1" fill="#334155" stroke="#e879f9" strokeWidth="1.1" />
          <rect x="44" y="21" width="4" height="20" rx="1" fill="#f59e0b" />
          <circle cx="20" cy="31" r="4" fill="#d946ef" stroke="#fae8ff" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};

export const GrenadeArt: React.FC<{ grenade: GrenadeDef; className?: string }> = ({
  grenade,
  className = 'w-11 h-11',
}) => {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="36" r="22" fill={grenade.primaryColor} fillOpacity="0.2" />
      {/* Pin & Spoon Lever */}
      <rect x="27" y="10" width="10" height="7" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />
      <circle cx="22" cy="14" r="4.5" fill="none" stroke="#e2e8f0" strokeWidth="2" />
      <path d="M37 12 Q47 14, 48 27" fill="none" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />

      {/* Grenade Casing Body */}
      {grenade.id === 'emp_grenade' ? (
        <g>
          <polygon
            points="32,17 47,26 47,44 32,53 17,44 17,26"
            fill="#0f172a"
            stroke={grenade.primaryColor}
            strokeWidth="2.2"
          />
          <path d="M34 24 L26 35 L33 35 L30 46 L39 33 L32 33 Z" fill={grenade.glowColor} />
        </g>
      ) : grenade.id === 'thermite_grenade' ? (
        <g>
          <rect
            x="20"
            y="18"
            width="24"
            height="34"
            rx="6"
            fill="#1c1917"
            stroke={grenade.primaryColor}
            strokeWidth="2.2"
          />
          <rect x="24" y="25" width="16" height="6" rx="2" fill={grenade.primaryColor} />
          <rect x="24" y="36" width="16" height="6" rx="2" fill={grenade.glowColor} />
        </g>
      ) : (
        <g>
          <ellipse
            cx="32"
            cy="36"
            rx="15"
            ry="17"
            fill="#0f172a"
            stroke={grenade.primaryColor}
            strokeWidth="2.2"
          />
          <line x1="18" y1="30" x2="46" y2="30" stroke={grenade.primaryColor} strokeWidth="1.5" />
          <line x1="18" y1="42" x2="46" y2="42" stroke={grenade.primaryColor} strokeWidth="1.5" />
          <circle cx="32" cy="36" r="4.2" fill={grenade.glowColor} />
        </g>
      )}
    </svg>
  );
};

export const OutfitArt: React.FC<{ outfit: OutfitDef; className?: string }> = ({
  outfit,
  className = 'w-12 h-12',
}) => {
  const isCyberSuit = outfit.realm === 'cyber';

  if (isCyberSuit) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="34" r="25" fill={outfit.trimColor} fillOpacity="0.16" />

        {/* Exo-Suit Back Thruster Wings (Valkyrie / Omega) */}
        {(outfit.style === 'neon_vanguard' || outfit.style === 'omega_titan') && (
          <g>
            <polygon points="16,25 6,16 10,36 19,35" fill={outfit.hoodColor} stroke={outfit.trimColor} strokeWidth="1.4" />
            <polygon points="48,25 58,16 54,36 45,35" fill={outfit.hoodColor} stroke={outfit.trimColor} strokeWidth="1.4" />
          </g>
        )}

        {/* Armored Torso Chassis */}
        <polygon
          points="20,23 32,18 44,23 47,53 17,53"
          fill={outfit.cloakColor}
          stroke={outfit.trimColor}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Shoulder Armor Plates */}
        <polygon points="12,24 22,20 23,31 13,32" fill={outfit.hoodColor} stroke={outfit.trimColor} strokeWidth="1.5" />
        <polygon points="52,24 42,20 41,31 51,32" fill={outfit.hoodColor} stroke={outfit.trimColor} strokeWidth="1.5" />

        {/* Chest Reactor Core */}
        <polygon points="32,27 38,33 32,39 26,33" fill={outfit.accentColor} stroke="#ecfeff" strokeWidth="1.2" />
        <rect x="21" y="43" width="22" height="3.5" rx="1" fill={outfit.trimColor} fillOpacity="0.7" />

        {/* Tactical Helmet & Glowing Visor */}
        <polygon
          points="23,21 25,9 32,6 39,9 41,21"
          fill={outfit.hoodColor}
          stroke={outfit.trimColor}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <polygon points="25,13 39,13 37,18 27,18" fill={outfit.accentColor} />
        <line x1="27" y1="15.5" x2="37" y2="15.5" stroke="#ffffff" strokeWidth="1.2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="34" r="25" fill={outfit.accentColor} fillOpacity="0.14" />

      {/* Back Cape */}
      <path
        d="M17 24 L11 54 L53 54 L47 24 Z"
        fill={outfit.cloakColor}
        stroke={outfit.trimColor}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Inner Tunic / Armor Chestplate */}
      <path
        d="M21 25 L32 20 L43 25 L45 53 L19 53 Z"
        fill={outfit.hoodColor}
        stroke={outfit.trimColor}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Belt & Buckle */}
      <rect x="20" y="38" width="24" height="4.5" rx="1.2" fill="#0f172a" />
      <rect x="29" y="37" width="6" height="6.5" rx="1" fill={outfit.accentColor} />

      {/* Armored Shoulder Pauldrons */}
      {(outfit.style === 'sentinel' ||
        outfit.style === 'voidknight' ||
        outfit.style === 'dragonscale' ||
        outfit.style === 'frost_claus') && (
        <g>
          <path
            d="M14 25 Q18 19 25 23 L22 30 Q15 30 14 25 Z"
            fill={outfit.trimColor}
            stroke="#0f172a"
            strokeWidth="1.2"
          />
          <path
            d="M50 25 Q46 19 39 23 L42 30 Q49 30 50 25 Z"
            fill={outfit.trimColor}
            stroke="#0f172a"
            strokeWidth="1.2"
          />
        </g>
      )}

      {/* Style-specific Headgear */}
      {outfit.style === 'santa' ? (
        <g>
          <path d="M21 22 C24 8, 38 7, 47 17 L43 22 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
          <rect x="20" y="19" width="24" height="5" rx="2.5" fill="#f8fafc" />
          <circle cx="48" cy="17" r="4" fill="#ffffff" />
          <rect x="30" y="25" width="4" height="27" fill="#f8fafc" fillOpacity="0.9" />
        </g>
      ) : outfit.style === 'frost_claus' ? (
        <g>
          <path d="M21 22 L24 10 L29 16 L32 8 L35 16 L40 10 L43 22 Z" fill="#fde047" stroke="#f0f9ff" strokeWidth="1.3" />
          <rect x="20" y="20" width="24" height="4.5" rx="2" fill="#f0f9ff" />
          <circle cx="32" cy="17" r="2.2" fill="#38bdf8" />
        </g>
      ) : outfit.style === 'dragonscale' ? (
        <g>
          <circle cx="32" cy="17" r="8" fill={outfit.hoodColor} stroke="#fbbf24" strokeWidth="1.6" />
          <path d="M25 14 L15 7 L21 18 Z" fill="#fbbf24" />
          <path d="M39 14 L49 7 L43 18 Z" fill="#fbbf24" />
          <rect x="27" y="15.5" width="10" height="2.6" rx="1" fill="#fde047" />
        </g>
      ) : outfit.style === 'wraith' ? (
        <g>
          <path d="M22 23 C22 10, 42 10, 42 23 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.6" />
          <circle cx="28.5" cy="17.5" r="2" fill="#38bdf8" />
          <circle cx="35.5" cy="17.5" r="2" fill="#38bdf8" />
        </g>
      ) : outfit.style === 'voidknight' ? (
        <g>
          <path d="M23 22 L25 10 L32 7 L39 10 L41 22 Z" fill="#312e81" stroke="#c4b5fd" strokeWidth="1.6" />
          <rect x="26" y="14" width="12" height="3" rx="1" fill="#e9d5ff" />
        </g>
      ) : (
        <g>
          <path
            d="M22 23 C22 10, 42 10, 42 23 Z"
            fill={outfit.hoodColor}
            stroke={outfit.trimColor}
            strokeWidth="1.6"
          />
          <circle cx="32" cy="18" r="4.5" fill="#0f172a" />
          <circle cx="30.2" cy="17.5" r="1.2" fill={outfit.accentColor} />
          <circle cx="33.8" cy="17.5" r="1.2" fill={outfit.accentColor} />
        </g>
      )}
    </svg>
  );
};

export const PotionArt: React.FC<{ kind: PotionKind; className?: string }> = ({
  kind,
  className = 'w-11 h-11',
}) => {
  const def = POTION_DEFS[kind];
  const isFaceted = kind === 'double_power' || kind === 'poison';
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="36" r="22" fill={def.color} fillOpacity="0.18" />
      <rect x="27" y="9" width="10" height="7" rx="2" fill="#d6b287" />
      <rect x="25" y="15" width="14" height="5" rx="1.5" fill="#94a3b8" />
      {isFaceted ? (
        <polygon
          points="32,20 50,36 42,54 22,54 14,36"
          fill={def.color}
          stroke="#f8fafc"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : (
        <circle cx="32" cy="38" r="17" fill={def.color} stroke="#f8fafc" strokeWidth="2" />
      )}
      <circle cx="26" cy="32" r="4" fill="#ffffff" fillOpacity="0.55" />
      <circle cx="37" cy="43" r="2.2" fill="#ffffff" fillOpacity="0.38" />
    </svg>
  );
};
