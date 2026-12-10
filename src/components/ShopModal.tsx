import React, { useEffect, useState } from 'react';
import {
  getRealmOutfits,
  getRealmWeapons,
  GRENADES,
  POTION_DEFS,
} from '../game/catalog';
import { formatKeyBindLabel } from '../game/rules';
import type {
  GrenadeId,
  HudSnapshot,
  ItemRarity,
  OutfitId,
  PotionKind,
  WeaponId,
} from '../game/types';
import { GrenadeArt, OutfitArt, PotionArt, WeaponArt } from './ItemArt';

interface ShopModalProps {
  hud: HudSnapshot;
  onBuyOrEquipWeapon: (id: WeaponId) => void;
  onBuyOrEquipOutfit: (id: OutfitId) => void;
  onBuyOrEquipGrenade: (id: GrenadeId) => void;
  onClose: () => void;
}

const RARITY_COLOR: Record<ItemRarity, string> = {
  Common: '#94a3b8',
  Rare: '#38bdf8',
  Epic: '#c084fc',
  Legendary: '#fbbf24',
  Festive: '#f87171',
  Cyber: '#22d3ee',
};

const POTION_ORDER: PotionKind[] = [
  'double_power',
  'double_hp',
  'poison',
  'haste',
  'lantern_surge',
  'heal',
];

export const ShopModal: React.FC<ShopModalProps> = ({
  hud,
  onBuyOrEquipWeapon,
  onBuyOrEquipOutfit,
  onBuyOrEquipGrenade,
  onClose,
}) => {
  const isCyber = hud.realm === 'cyber';
  const realmWeapons = getRealmWeapons(hud.realm);
  const realmOutfits = getRealmOutfits(hud.realm);

  const [tab, setTab] = useState<'weapons' | 'clothes' | 'grenades' | 'potions'>('weapons');

  useEffect(() => {
    if (!isCyber && tab === 'grenades') {
      setTab('weapons');
    }
  }, [isCyber, tab]);

  const maxWeaponDmg = isCyber ? 150 : 110;
  const maxWeaponRange = isCyber ? 580 : 110;
  const maxOutfitHp = isCyber ? 270 : 240;
  const maxOutfitSpeed = isCyber ? 280 : 270;

  const panelClass = isCyber ? 'cyber-panel' : 'cave-panel';
  const ctaClass = isCyber ? 'cyber-cta' : 'forge-cta';
  const btnClass = isCyber ? 'cyber-btn' : 'iron-btn';
  const cornerBorderClass = isCyber ? 'border-cyan-400/55' : 'border-amber-400/45';

  return (
    <div
      data-testid="shop-modal"
      data-realm={hud.realm}
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(3, 5, 10, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isCyber ? 'Modern Tech Armory' : 'Cavern Armory and Shop'}
    >
      <div className={`${panelClass} w-full max-w-3xl max-h-[92dvh] overflow-y-auto touch-pan-y rounded-[8px] p-5 sm:p-6`}>
        <span className={`pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t border-l ${cornerBorderClass}`} aria-hidden="true" />
        <span className={`pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t border-r ${cornerBorderClass}`} aria-hidden="true" />
        <span className={`pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l ${cornerBorderClass}`} aria-hidden="true" />
        <span className={`pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r ${cornerBorderClass}`} aria-hidden="true" />

        {/* Header Row */}
        <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0 flex-1">
            <h2
              className={`font-display text-xl sm:text-2xl font-bold tracking-wider ${
                isCyber ? 'text-cyan-100' : 'text-amber-100'
              }`}
            >
              {isCyber ? 'Modern Tech Armory' : 'Cavern Armory'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-400 mt-0.5">
              {isCyber
                ? `Equip plasma blasters, railguns, exo-suits, and tactical grenades (Throw Key: ${formatKeyBindLabel(hud.grenadeKey)}).`
                : 'Unlock legendary weapons with unique kill effects, Holiday skins, and power potions.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#070a10] border ${
                isCyber ? 'border-cyan-400/40' : 'border-amber-500/35'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="#eab308" stroke="#fef08a" strokeWidth="1.8" />
                <circle cx="12" cy="12" r="5" fill="none" stroke="#a16207" strokeWidth="1.5" />
                <rect x="11" y="8.5" width="2" height="7" fill="#fef9c3" />
              </svg>
              <span
                data-testid="shop-coins"
                className="font-mono-num text-sm font-bold text-amber-300"
              >
                {hud.coins} Gold
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
              aria-label="Close shop"
              className={`${btnClass} px-4 py-2 min-h-[42px] sm:min-h-[38px] rounded-[6px] text-stone-200 hover:text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0`}
            >
              Close
            </button>
          </div>
        </div>

        <div className="brass-divider mb-4" aria-hidden="true" />

        {/* Segmented Category Tabs */}
        <div
          className={`grid ${isCyber ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-1.5 p-1 rounded-[6px] bg-[#070910] border ${
            isCyber ? 'border-cyan-400/20' : 'border-amber-200/15'
          } mb-5`}
        >
          <button
            type="button"
            data-testid="shop-tab-weapons"
            onClick={() => setTab('weapons')}
            className={`py-2.5 sm:py-2 px-2.5 min-h-[42px] sm:min-h-[38px] rounded-[4px] font-display text-[11px] sm:text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'weapons' ? ctaClass : 'text-stone-400 hover:text-stone-100'
            }`}
          >
            {isCyber ? `Guns (${realmWeapons.length})` : `Weapons (${realmWeapons.length})`}
          </button>

          <button
            type="button"
            data-testid="shop-tab-clothes"
            onClick={() => setTab('clothes')}
            className={`py-2.5 sm:py-2 px-2.5 min-h-[42px] sm:min-h-[38px] rounded-[4px] font-display text-[11px] sm:text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'clothes' ? ctaClass : 'text-stone-400 hover:text-stone-100'
            }`}
          >
            {isCyber ? `Exo-Suits (${realmOutfits.length})` : `Skins (${realmOutfits.length})`}
          </button>

          {isCyber && (
            <button
              type="button"
              data-testid="shop-tab-grenades"
              onClick={() => setTab('grenades')}
              className={`py-2.5 sm:py-2 px-2.5 min-h-[42px] sm:min-h-[38px] rounded-[4px] font-display text-[11px] sm:text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === 'grenades' ? ctaClass : 'text-stone-400 hover:text-stone-100'
              }`}
            >
              Grenades ({GRENADES.length})
            </button>
          )}

          <button
            type="button"
            data-testid="shop-tab-potions"
            onClick={() => setTab('potions')}
            className={`py-2.5 sm:py-2 px-2.5 min-h-[42px] sm:min-h-[38px] rounded-[4px] font-display text-[11px] sm:text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'potions' ? ctaClass : 'text-stone-400 hover:text-stone-100'
            }`}
          >
            Potions (6)
          </button>
        </div>

        {/* Tab Body */}
        {tab === 'potions' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {POTION_ORDER.map((kind) => {
              const def = POTION_DEFS[kind];
              return (
                <div
                  key={kind}
                  className="rounded-[6px] p-4 bg-[#0b0a10] border border-amber-200/16 flex items-center gap-3.5"
                >
                  <div
                    className="w-14 h-14 rounded-[6px] flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: '#12101a',
                      borderColor: `${def.color}66`,
                    }}
                  >
                    <PotionArt kind={kind} className="w-11 h-11" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-stone-100 truncate">
                        {def.name}
                      </span>
                      <span
                        className="text-[10px] font-mono-num font-bold uppercase tracking-wider"
                        style={{ color: def.color }}
                      >
                        {def.shortLabel}
                      </span>
                    </div>
                    <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                      {def.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : tab === 'grenades' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {GRENADES.map((grenade) => {
              const owned = hud.ownedGrenades.includes(grenade.id);
              const equipped = hud.equippedGrenade === grenade.id;
              const affordable = hud.coins >= grenade.price;
              const rColor = RARITY_COLOR[grenade.rarity];
              const dmgPct = Math.min(100, Math.round((grenade.damage / 280) * 100));
              const blastPct = Math.min(100, Math.round((grenade.blastRadius / 180) * 100));

              return (
                <div
                  key={grenade.id}
                  className={`rounded-[6px] p-4 flex flex-col justify-between gap-3.5 border transition-colors ${
                    equipped
                      ? 'bg-[#0a1b2b] border-cyan-400/80'
                      : 'bg-[#070f19] border-cyan-300/18 hover:border-cyan-300/45'
                  }`}
                >
                  <div>
                    <div className="flex items-start gap-3 mb-3">
                      <div
                        className="w-14 h-14 rounded-[6px] flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: '#091522',
                          borderColor: equipped ? '#22d3ee' : `${rColor}55`,
                        }}
                      >
                        <GrenadeArt grenade={grenade} className="w-11 h-11" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-bold uppercase tracking-widest"
                            style={{ color: rColor }}
                          >
                            {grenade.rarity}
                          </span>
                          <span className="text-[10px] font-mono-num text-cyan-300 uppercase">
                            Key [{formatKeyBindLabel(hud.grenadeKey)}]
                          </span>
                        </div>
                        <div className="font-display text-sm font-bold text-stone-100 truncate mt-0.5">
                          {grenade.name}
                        </div>
                        <div className="text-xs text-stone-400 mt-0.5">{grenade.statLabel}</div>
                      </div>
                    </div>

                    <p className="text-xs text-stone-400 mb-3 leading-relaxed">
                      {grenade.description}
                    </p>

                    <div className="space-y-2 text-[11px]">
                      <div>
                        <div className="flex justify-between text-stone-400 mb-1">
                          <span>Blast Damage</span>
                          <span className="font-mono-num text-stone-200 font-semibold">
                            {grenade.damage}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-[2px] bg-[#04070d] overflow-hidden">
                          <div
                            className="h-full rounded-[2px]"
                            style={{ width: `${dmgPct}%`, backgroundColor: grenade.primaryColor }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-stone-400 mb-1">
                          <span>Blast Radius</span>
                          <span className="font-mono-num text-stone-200 font-semibold">
                            {grenade.blastRadius}px
                          </span>
                        </div>
                        <div className="h-1.5 rounded-[2px] bg-[#04070d] overflow-hidden">
                          <div
                            className="h-full rounded-[2px] bg-amber-400/90"
                            style={{ width: `${blastPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!owned && !affordable}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onBuyOrEquipGrenade(grenade.id);
                    }}
                    className={`w-full py-2.5 sm:py-2 px-3 min-h-[42px] sm:min-h-[38px] rounded-[5px] text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                      equipped
                        ? 'bg-emerald-950/75 text-emerald-300 border border-emerald-500/40 cursor-default'
                        : owned
                          ? `${btnClass} text-stone-100 hover:text-cyan-200 cursor-pointer`
                          : affordable
                            ? `${ctaClass} cursor-pointer`
                            : 'bg-[#0b121c] text-stone-500 border border-stone-800/80 cursor-not-allowed'
                    }`}
                  >
                    {equipped
                      ? 'Equipped'
                      : owned
                        ? 'Equip Grenade'
                        : `Buy · ${grenade.price} Gold`}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {tab === 'weapons'
              ? realmWeapons.map((weapon) => {
                  const owned = hud.ownedWeapons.includes(weapon.id);
                  const equipped = hud.equippedWeapon === weapon.id;
                  const affordable = hud.coins >= weapon.price;
                  const dmgPct = Math.min(100, Math.round((weapon.damage / maxWeaponDmg) * 100));
                  const rangePct = Math.min(100, Math.round((weapon.range / maxWeaponRange) * 100));
                  const rColor = RARITY_COLOR[weapon.rarity];

                  return (
                    <div
                      key={weapon.id}
                      className={`rounded-[6px] p-4 flex flex-col justify-between gap-3.5 border transition-colors ${
                        equipped
                          ? isCyber
                            ? 'bg-[#0a1b2b] border-cyan-400/80'
                            : 'bg-[#171422] border-amber-400/75'
                          : weapon.isFestive
                            ? 'bg-[#101420] border-sky-400/30 hover:border-rose-400/50'
                            : isCyber
                              ? 'bg-[#070f19] border-cyan-300/18 hover:border-cyan-300/45'
                              : 'bg-[#0b0a10] border-amber-200/14 hover:border-amber-200/32'
                      }`}
                    >
                      <div>
                        <div className="flex items-start gap-3 mb-2.5">
                          <div
                            className="w-14 h-14 rounded-[6px] flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: isCyber ? '#091522' : '#110f19',
                              borderColor: equipped
                                ? isCyber
                                  ? '#22d3ee'
                                  : 'rgba(251, 191, 36, 0.65)'
                                : `${rColor}44`,
                            }}
                          >
                            <WeaponArt weapon={weapon} className="w-12 h-12" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[10px] font-bold uppercase tracking-widest"
                                style={{ color: rColor }}
                              >
                                {weapon.isFestive ? 'Christmas Event' : weapon.rarity}
                              </span>
                              {weapon.innateEffect && (
                                <span
                                  className="text-[10px] font-bold uppercase tracking-wider"
                                  style={{
                                    color:
                                      weapon.innateEffect === 'poison'
                                        ? '#a3e635'
                                        : weapon.innateEffect === 'shock'
                                          ? '#38bdf8'
                                          : '#7dd3fc',
                                  }}
                                >
                                  {weapon.innateEffect === 'poison'
                                    ? 'Poison DoT'
                                    : weapon.innateEffect === 'shock'
                                      ? 'Arc Shock'
                                      : 'Frost Chill'}
                                </span>
                              )}
                            </div>
                            <div className="font-display text-sm font-bold text-stone-100 truncate mt-0.5">
                              {weapon.name}
                            </div>
                            <div className="text-xs text-stone-400 mt-0.5">{weapon.statLabel}</div>
                          </div>
                        </div>

                        {/* Signature Per-Weapon Kill Effect Line */}
                        <div className="flex items-center justify-between text-[11px] mb-2.5 py-1 border-y border-white/10">
                          <span className="text-stone-400">Kill Effect</span>
                          <span
                            className="font-semibold truncate ml-2"
                            style={{ color: weapon.gemColor }}
                          >
                            {weapon.killEffectLabel}
                          </span>
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div>
                            <div className="flex justify-between text-stone-400 mb-1">
                              <span>{isCyber ? 'Firepower' : 'Damage'}</span>
                              <span className="font-mono-num text-stone-200 font-semibold">
                                {weapon.damage}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-[2px] bg-[#060609] overflow-hidden">
                              <div
                                className="h-full rounded-[2px]"
                                style={{
                                  width: `${dmgPct}%`,
                                  backgroundColor: weapon.bladeColor,
                                }}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-stone-400 mb-1">
                              <span>{isCyber ? 'Effective Range' : 'Reach'}</span>
                              <span className="font-mono-num text-stone-200 font-semibold">
                                {weapon.range}px
                              </span>
                            </div>
                            <div className="h-1.5 rounded-[2px] bg-[#060609] overflow-hidden">
                              <div
                                className="h-full rounded-[2px]"
                                style={{
                                  width: `${rangePct}%`,
                                  backgroundColor: isCyber ? '#22d3ee' : '#fbbf24',
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!owned && !affordable}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onBuyOrEquipWeapon(weapon.id);
                        }}
                        className={`w-full py-2.5 sm:py-2 px-3 min-h-[42px] sm:min-h-[38px] rounded-[5px] text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                          equipped
                            ? 'bg-emerald-950/75 text-emerald-300 border border-emerald-500/40 cursor-default'
                            : owned
                              ? `${btnClass} text-stone-100 hover:text-amber-200 cursor-pointer`
                              : affordable
                                ? `${ctaClass} cursor-pointer`
                                : 'bg-[#121017] text-stone-500 border border-stone-800/80 cursor-not-allowed'
                        }`}
                      >
                        {equipped
                          ? 'Equipped'
                          : owned
                            ? isCyber
                              ? 'Equip Blaster'
                              : 'Equip Weapon'
                            : `Buy · ${weapon.price} Gold`}
                      </button>
                    </div>
                  );
                })
              : realmOutfits.map((outfit) => {
                  const owned = hud.ownedOutfits.includes(outfit.id);
                  const equipped = hud.equippedOutfit === outfit.id;
                  const affordable = hud.coins >= outfit.price;
                  const hpPct = Math.min(100, Math.round((outfit.maxHp / maxOutfitHp) * 100));
                  const speedPct = Math.min(
                    100,
                    Math.round((outfit.speed / maxOutfitSpeed) * 100)
                  );
                  const rColor = RARITY_COLOR[outfit.rarity];

                  return (
                    <div
                      key={outfit.id}
                      className={`rounded-[6px] p-4 flex flex-col justify-between gap-3.5 border transition-colors ${
                        equipped
                          ? isCyber
                            ? 'bg-[#0a1b2b] border-cyan-400/80'
                            : 'bg-[#171422] border-amber-400/75'
                          : outfit.isFestive
                            ? 'bg-[#101420] border-sky-400/30 hover:border-rose-400/50'
                            : isCyber
                              ? 'bg-[#070f19] border-cyan-300/18 hover:border-cyan-300/45'
                              : 'bg-[#0b0a10] border-amber-200/14 hover:border-amber-200/32'
                      }`}
                    >
                      <div>
                        <div className="flex items-start gap-3 mb-3">
                          <div
                            className="w-14 h-14 rounded-[6px] flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: isCyber ? '#091522' : '#110f19',
                              borderColor: equipped
                                ? isCyber
                                  ? '#22d3ee'
                                  : 'rgba(251, 191, 36, 0.65)'
                                : `${rColor}44`,
                            }}
                          >
                            <OutfitArt outfit={outfit} className="w-12 h-12" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span
                              className="text-[10px] font-bold uppercase tracking-widest"
                              style={{ color: rColor }}
                            >
                              {outfit.isFestive ? 'Christmas Event' : outfit.rarity}
                            </span>
                            <div className="font-display text-sm font-bold text-stone-100 truncate mt-0.5">
                              {outfit.name}
                            </div>
                            <div className="text-xs text-stone-400 mt-0.5">{outfit.statLabel}</div>
                          </div>
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div>
                            <div className="flex justify-between text-stone-400 mb-1">
                              <span>{isCyber ? 'Exo Integrity' : 'Vitality'}</span>
                              <span className="font-mono-num text-stone-200 font-semibold">
                                {outfit.maxHp} HP
                              </span>
                            </div>
                            <div className="h-1.5 rounded-[2px] bg-[#060609] overflow-hidden">
                              <div
                                className="h-full rounded-[2px] bg-rose-500/90"
                                style={{ width: `${hpPct}%` }}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-stone-400 mb-1">
                              <span>{isCyber ? 'Thruster & Optics' : 'Speed & Lantern'}</span>
                              <span className="font-mono-num text-stone-200 font-semibold">
                                {outfit.speed}
                                {outfit.lanternBonus > 0 ? ` · +${outfit.lanternBonus}px` : ''}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-[2px] bg-[#060609] overflow-hidden">
                              <div
                                className="h-full rounded-[2px] bg-sky-400/90"
                                style={{ width: `${speedPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!owned && !affordable}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onBuyOrEquipOutfit(outfit.id);
                        }}
                        className={`w-full py-2.5 sm:py-2 px-3 min-h-[42px] sm:min-h-[38px] rounded-[5px] text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                          equipped
                            ? 'bg-emerald-950/75 text-emerald-300 border border-emerald-500/40 cursor-default'
                            : owned
                              ? `${btnClass} text-stone-100 hover:text-amber-200 cursor-pointer`
                              : affordable
                                ? `${ctaClass} cursor-pointer`
                                : 'bg-[#121017] text-stone-500 border border-stone-800/80 cursor-not-allowed'
                        }`}
                      >
                        {equipped
                          ? 'Equipped'
                          : owned
                            ? isCyber
                              ? 'Equip Exo-Suit'
                              : 'Equip Skin'
                            : `Buy · ${outfit.price} Gold`}
                      </button>
                    </div>
                  );
                })}
          </div>
        )}
      </div>
    </div>
  );
};
