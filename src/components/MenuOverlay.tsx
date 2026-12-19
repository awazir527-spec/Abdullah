import React from 'react';
import {
  Camera,
  Check,
  Coins,
  Crosshair,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Star,
  Target,
  Trophy,
  User,
  Volume2,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ACHIEVEMENTS,
  computeWeaponStats,
  GAME_MODES,
  MISSIONS,
  OPERATIVES,
  WEAPONS,
  xpForLevel,
} from '../game/data';
import {
  GameMode,
  GraphicsQuality,
  PlayerProgress,
  PlayerSettings,
  ScreenId,
  WeaponId,
  WeaponUpgradeState,
} from '../game/types';

interface MenuOverlayProps {
  screen: ScreenId;
  progress: PlayerProgress;
  onNavigate: (screen: ScreenId) => void;
  onStartMode: (mode: GameMode, missionId: number | null, useAr: boolean) => void;
  onEquipWeapon: (id: WeaponId) => void;
  onUnlockWeapon: (id: WeaponId) => void;
  onUpgradeWeapon: (id: WeaponId, field: keyof WeaponUpgradeState) => void;
  onSelectOperative: (id: string) => void;
  onUnlockOperative: (id: string) => void;
  onClaimAchievement: (id: string) => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onUpdateCallsign: (callsign: string) => void;
  onResetProgress: () => void;
}

const MAX_UPGRADE_LVL = 5;

function upgradeCost(base: number, lvl: number): number {
  return Math.round(base * Math.pow(1.45, lvl));
}

export const MenuOverlay: React.FC<MenuOverlayProps> = ({
  screen,
  progress,
  onNavigate,
  onStartMode,
  onEquipWeapon,
  onUnlockWeapon,
  onUpgradeWeapon,
  onSelectOperative,
  onUnlockOperative,
  onClaimAchievement,
  onUpdateSettings,
  onUpdateCallsign,
  onResetProgress,
}) => {
  const activeOperative = OPERATIVES.find((o) => o.id === progress.selectedOperative) ?? OPERATIVES[0];
  const nextXp = xpForLevel(progress.level);
  const completedCount = Object.keys(progress.completedMissions).length;

  const navItems: { id: ScreenId; label: string }[] = [
    { id: 'menu', label: 'Play' },
    { id: 'missions', label: 'Missions' },
    { id: 'weapons', label: 'Weapons' },
    { id: 'profile', label: 'Profile' },
    { id: 'scoreboard', label: 'Scores' },
  ];

  const getAchievementValue = (metric: string): number => {
    switch (metric) {
      case 'kills':
        return progress.stats.totalKills;
      case 'headshots':
        return progress.stats.totalHeadshots;
      case 'bossKills':
        return progress.stats.totalBossKills;
      case 'missions':
        return completedCount;
      case 'waves':
        return progress.stats.highestWave;
      case 'upgrades':
        return progress.stats.totalUpgrades;
      case 'score':
        return progress.stats.highestScore;
      default:
        return 0;
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col pointer-events-none">
      {/* 3-Zone Top Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-8 px-6 md:px-10 py-4 bg-gradient-to-b from-[#070b12]/95 via-[#070b12]/75 to-transparent">
        <button
          onClick={() => onNavigate('menu')}
          className="font-display text-lg md:text-xl font-bold tracking-wider text-[#F4F7FB] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Light Wars AR
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                screen === item.id
                  ? 'text-[#22D3EE] border-b border-[#22D3EE]'
                  : 'text-slate-300 hover:text-white border-b border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          onClick={() => onNavigate('settings')}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-slate-800/90 hover:bg-slate-700 text-[#F4F7FB] border border-slate-600/50 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          Settings
        </button>
      </header>

      {/* Mobile compact nav */}
      <div className="md:hidden pointer-events-auto flex items-center gap-2 overflow-x-auto px-4 pb-2">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer ${
              screen === item.id ? 'bg-[#22D3EE] text-[#070B12]' : 'bg-[#0D1420]/90 text-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Screen Content */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden px-5 md:px-10 pb-6">
        {screen === 'menu' && (
          <div className="flex-1 flex flex-col justify-between py-4 md:py-8">
            {/* Hero block left-anchored so 3D showcase remains unobstructed */}
            <div className="max-w-xl pointer-events-auto">
              <p className="text-xs font-medium tracking-widest text-[#22D3EE] uppercase mb-3">
                Abdullah Edition · Level {progress.level} · {progress.coins} Coins
              </p>
              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold leading-[1.04] tracking-tight text-white [text-wrap:balance]">
                Tactical AR Combat in Real Space
              </h1>
              <p className="mt-4 text-sm md:text-base text-slate-300 max-w-md leading-relaxed">
                Engage tactical scout troopers, airborne jetpack commandos, and elite Strike Commanders through your live rear camera or in the full 3D arena.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => onStartMode('survival', null, false)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Game
                </button>
                <button
                  onClick={() => onStartMode('survival', null, true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-[#0E1826]/95 hover:bg-[#17263A] text-[#22D3EE] border border-[#22D3EE]/50 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Open AR Mode
                </button>
                <PWAInstallButton variant="hero" />
              </div>
              <p className="mt-3 text-xs text-slate-400">
                WebAR Edition · Desktop & mobile browser playable · Progress saved locally
              </p>
            </div>

            {/* Bottom Game Mode Selector Rail */}
            <div className="pointer-events-auto mt-auto pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      if (m.id === 'mission') {
                        onNavigate('missions');
                      } else {
                        onStartMode(m.id, null, progress.settings.arCameraPreferred && m.id === 'survival');
                      }
                    }}
                    className="hud-panel text-left px-4 py-3.5 rounded-md hover:border-[#22D3EE]/60 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-white group-hover:text-[#22D3EE] transition-colors truncate">
                        {m.name}
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">{m.subtitle}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400 line-clamp-2">{m.detail}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {screen === 'missions' && (
          <div className="pointer-events-auto flex-1 min-h-0 flex flex-col max-w-6xl w-full mx-auto pt-2">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-white">Campaign Missions</h2>
                <p className="text-sm text-slate-400 mt-1">
                  {completedCount} of 20 completed · Unlock weapons at Missions 3, 6, 10, and 15
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300 font-mono-num">
                <Coins className="w-4 h-4 text-[#F59E0B]" />
                <span>{progress.coins} Coins</span>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-4">
              {MISSIONS.map((mission) => {
                const record = progress.completedMissions[mission.id];
                const unlocked = mission.id === 1 || Boolean(progress.completedMissions[mission.id - 1]);
                const rewardWeapon = mission.unlockWeaponId
                  ? WEAPONS.find((w) => w.id === mission.unlockWeaponId)?.name
                  : null;

                return (
                  <div
                    key={mission.id}
                    className={`hud-panel-strong rounded-md p-4 flex flex-col justify-between gap-3 ${
                      !unlocked ? 'opacity-60' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-mono-num">
                          Mission {String(mission.id).padStart(2, '0')} · {mission.sector}
                        </span>
                        {record ? (
                          <span className="flex items-center gap-0.5 text-[#F59E0B]">
                            {[1, 2, 3].map((s) => (
                              <Star
                                key={s}
                                className={`w-3 h-3 ${s <= record.stars ? 'fill-current' : 'text-slate-600'}`}
                              />
                            ))}
                          </span>
                        ) : mission.isBossMission ? (
                          <span className="text-[#EF4444] font-semibold">Boss</span>
                        ) : null}
                      </div>
                      <h3 className="font-display text-base font-bold text-white mt-1">{mission.title}</h3>
                      <p className="text-xs text-slate-300 mt-1">{mission.objective}</p>
                      <p className="text-[11px] text-slate-400 mt-2 font-mono-num">
                        {mission.waves.length} waves · {mission.rewardCoins} coins · {mission.rewardXp} XP
                      </p>
                      {rewardWeapon && (
                        <p className="text-[11px] text-[#22D3EE] mt-1 font-medium">
                          Unlocks {rewardWeapon}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        disabled={!unlocked}
                        onClick={() => onStartMode('mission', mission.id, false)}
                        className={`flex-1 py-2 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          unlocked
                            ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12]'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {unlocked ? (record ? 'Replay' : 'Play') : 'Locked'}
                      </button>
                      {unlocked && (
                        <button
                          onClick={() => onStartMode('mission', mission.id, true)}
                          className="py-2 px-2.5 rounded text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-[#22D3EE] cursor-pointer"
                          title="Play in AR Mode"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {screen === 'weapons' && (
          <div className="pointer-events-auto flex-1 min-h-0 flex flex-col max-w-6xl w-full mx-auto pt-2">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-white">Weapon Armory</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Equip unlocked firearms or upgrade damage, fire rate, magazine capacity, and reload speed.
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm text-[#F59E0B] font-mono-num font-semibold">
                <Coins className="w-4 h-4" />
                <span>{progress.coins} Coins</span>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin pr-1 grid grid-cols-1 lg:grid-cols-2 gap-3 pb-4">
              {WEAPONS.map((weapon) => {
                const isUnlocked = progress.unlockedWeapons.includes(weapon.id);
                const isEquipped = progress.selectedWeapon === weapon.id;
                const up = progress.weaponUpgrades[weapon.id];
                const stats = computeWeaponStats(
                  weapon.id,
                  up,
                  activeOperative.damageBonusPct,
                  activeOperative.reloadBonusPct,
                );
                const canAffordUnlock = progress.coins >= weapon.unlockCost;

                const upgradeRows: { key: keyof WeaponUpgradeState; label: string; value: string }[] = [
                  { key: 'damageLvl', label: 'Damage', value: `${stats.damage}` },
                  { key: 'fireRateLvl', label: 'Fire Rate', value: `${stats.fireRate}/s` },
                  { key: 'magLvl', label: 'Magazine', value: `${stats.magSize}` },
                  { key: 'reloadLvl', label: 'Reload', value: `${stats.reloadTime}s` },
                ];

                return (
                  <div key={weapon.id} className="hud-panel-strong rounded-md p-5 flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-400">
                          {weapon.role} · {weapon.automatic ? 'Full Auto' : 'Semi Auto'} · {weapon.pellets > 1 ? `${weapon.pellets}x Spread` : 'Single Beam'}
                        </p>
                        <h3 className="font-display text-xl font-bold text-white mt-0.5">{weapon.name}</h3>
                        <p className="text-xs text-slate-300 mt-1 max-w-md">{weapon.description}</p>
                      </div>

                      {isUnlocked ? (
                        <button
                          onClick={() => onEquipWeapon(weapon.id)}
                          className={`px-4 py-2 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                            isEquipped
                              ? 'bg-[#22D3EE] text-[#070B12]'
                              : 'bg-slate-800 hover:bg-slate-700 text-white'
                          }`}
                        >
                          {isEquipped ? 'Equipped' : 'Equip'}
                        </button>
                      ) : (
                        <button
                          disabled={!canAffordUnlock}
                          onClick={() => onUnlockWeapon(weapon.id)}
                          className={`px-4 py-2 rounded text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                            canAffordUnlock
                              ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12]'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Unlock ({weapon.unlockCost})
                        </button>
                      )}
                    </div>

                    {/* Visual color strip for beam signature */}
                    <div className="h-1 w-full bg-slate-800 rounded overflow-hidden">
                      <div className="h-full" style={{ width: '100%', backgroundColor: weapon.beamColor }} />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {upgradeRows.map((row) => {
                        const lvl = up[row.key];
                        const cost = upgradeCost(weapon.upgradeCostBase, lvl);
                        const maxed = lvl >= MAX_UPGRADE_LVL;
                        const canBuy = isUnlocked && !maxed && progress.coins >= cost;
                        return (
                          <div key={row.key} className="bg-slate-900/70 rounded p-2.5 border border-slate-700/40">
                            <div className="text-[11px] text-slate-400">{row.label}</div>
                            <div className="font-mono-num text-sm font-bold text-white mt-0.5">{row.value}</div>
                            <div className="flex gap-0.5 mt-1.5">
                              {Array.from({ length: MAX_UPGRADE_LVL }).map((_, idx) => (
                                <div
                                  key={idx}
                                  className="h-1 flex-1 rounded-sm"
                                  style={{ backgroundColor: idx < lvl ? weapon.beamColor : 'rgba(100,116,139,0.35)' }}
                                />
                              ))}
                            </div>
                            <button
                              disabled={!canBuy}
                              onClick={() => onUpgradeWeapon(weapon.id, row.key)}
                              className={`mt-2 w-full py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                maxed
                                  ? 'bg-slate-800 text-emerald-400 cursor-default'
                                  : canBuy
                                    ? 'bg-slate-700 hover:bg-slate-600 text-white'
                                    : 'bg-slate-800/60 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {maxed ? 'Max' : `${cost} c`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {screen === 'profile' && (
          <div className="pointer-events-auto flex-1 min-h-0 flex flex-col max-w-6xl w-full mx-auto pt-2 overflow-y-auto scrollbar-thin pb-6 gap-6">
            {/* Header Summary */}
            <div className="hud-panel-strong rounded-md p-5 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-md bg-[#22D3EE]/15 border border-[#22D3EE]/40 flex items-center justify-center shrink-0">
                  <User className="w-6 h-6 text-[#22D3EE]" />
                </div>
                <div className="min-w-0">
                  <label className="text-[11px] text-slate-400 block">Player Callsign</label>
                  <input
                    value={progress.callsign}
                    onChange={(e) => onUpdateCallsign(e.target.value.slice(0, 18))}
                    className="bg-transparent border-b border-slate-600 focus:border-[#22D3EE] outline-none font-display text-xl font-bold text-white w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-white">Level {progress.level}</span>
                  <span className="font-mono-num text-slate-400">
                    {progress.xp} / {nextXp} XP
                  </span>
                </div>
                <div className="h-2 bg-slate-800 rounded overflow-hidden">
                  <div
                    className="h-full bg-[#22D3EE] transition-all"
                    style={{ width: `${Math.min(100, (progress.xp / nextXp) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <div className="font-mono-num text-lg font-bold text-[#F59E0B]">{progress.coins}</div>
                  <div className="text-[11px] text-slate-400">Coins</div>
                </div>
                <div>
                  <div className="font-mono-num text-lg font-bold text-white">{progress.stats.totalKills}</div>
                  <div className="text-[11px] text-slate-400">Eliminations</div>
                </div>
                <div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {progress.stats.totalShotsFired > 0
                      ? `${Math.round((progress.stats.totalShotsHit / progress.stats.totalShotsFired) * 100)}%`
                      : '0%'}
                  </div>
                  <div className="text-[11px] text-slate-400">Accuracy</div>
                </div>
              </div>
            </div>

            {/* Unlockable Operatives */}
            <section>
              <h3 className="font-display text-lg font-bold text-white mb-3">Operatives</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {OPERATIVES.map((op) => {
                  const unlocked = progress.unlockedOperatives.includes(op.id);
                  const selected = progress.selectedOperative === op.id;
                  const canUnlock = progress.coins >= op.unlockCost && progress.level >= op.unlockLevel;
                  return (
                    <div key={op.id} className="hud-panel rounded-md p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="h-1 w-10 rounded mb-2.5" style={{ backgroundColor: op.accentColor }} />
                        <h4 className="font-display text-base font-bold text-white">{op.name}</h4>
                        <p className="text-xs text-slate-400">{op.role}</p>
                        <p className="text-xs font-medium text-[#22D3EE] mt-2">{op.bonusLabel}</p>
                        {!unlocked && (
                          <p className="text-[11px] text-slate-400 mt-1">
                            Requires Level {op.unlockLevel} · {op.unlockCost} Coins
                          </p>
                        )}
                      </div>
                      {unlocked ? (
                        <button
                          onClick={() => onSelectOperative(op.id)}
                          className={`py-2 rounded text-xs font-semibold cursor-pointer ${
                            selected ? 'bg-[#22D3EE] text-[#070B12]' : 'bg-slate-800 hover:bg-slate-700 text-white'
                          }`}
                        >
                          {selected ? 'Active' : 'Select'}
                        </button>
                      ) : (
                        <button
                          disabled={!canUnlock}
                          onClick={() => onUnlockOperative(op.id)}
                          className={`py-2 rounded text-xs font-semibold cursor-pointer ${
                            canUnlock
                              ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12]'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Unlock ({op.unlockCost})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Achievements */}
            <section>
              <h3 className="font-display text-lg font-bold text-white mb-3">Mission Achievements</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ACHIEVEMENTS.map((ach) => {
                  const val = getAchievementValue(ach.metric);
                  const claimed = progress.claimedAchievements.includes(ach.id);
                  const done = val >= ach.goal;
                  return (
                    <div key={ach.id} className="hud-panel rounded-md p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-white">{ach.title}</span>
                          <span className="text-[11px] font-mono-num text-[#F59E0B]">+{ach.rewardCoins} c</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{ach.description}</p>
                        <div className="mt-2 h-1.5 bg-slate-800 rounded overflow-hidden">
                          <div
                            className="h-full bg-[#22D3EE]"
                            style={{ width: `${Math.min(100, (val / ach.goal) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <button
                        disabled={!done || claimed}
                        onClick={() => onClaimAchievement(ach.id)}
                        className={`px-3 py-2 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                          claimed
                            ? 'bg-emerald-950/60 text-emerald-400 cursor-default inline-flex items-center gap-1'
                            : done
                              ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12]'
                              : 'bg-slate-800/70 text-slate-400 cursor-not-allowed font-mono-num'
                        }`}
                      >
                        {claimed ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Claimed
                          </>
                        ) : done ? (
                          'Claim'
                        ) : (
                          `${Math.min(val, ach.goal)}/${ach.goal}`
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {screen === 'scoreboard' && (
          <div className="pointer-events-auto flex-1 min-h-0 flex flex-col max-w-5xl w-full mx-auto pt-2">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-white">Local Scoreboard</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Recorded operations saved on this device · Highest score:{' '}
                  <span className="font-mono-num text-white">{progress.stats.highestScore}</span>
                </p>
              </div>
              <Trophy className="w-6 h-6 text-[#F59E0B]" />
            </div>

            {progress.scoreboard.length === 0 ? (
              <div className="hud-panel-strong rounded-md p-10 text-center">
                <Target className="w-8 h-8 text-slate-500 mx-auto mb-3" />
                <h3 className="font-display text-lg font-bold text-white">No Operations Recorded</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Complete any survival run, mission, or boss fight to record your best score here.
                </p>
                <button
                  onClick={() => onStartMode('survival', null, false)}
                  className="mt-5 px-5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] text-sm font-semibold cursor-pointer"
                >
                  Start First Match
                </button>
              </div>
            ) : (
              <div className="hud-panel-strong rounded-md overflow-hidden flex-1 min-h-0 overflow-y-auto scrollbar-thin">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-900/90 text-xs text-slate-400 border-b border-slate-700/60">
                    <tr>
                      <th className="py-3 px-4 font-medium">Rank</th>
                      <th className="py-3 px-4 font-medium">Mode</th>
                      <th className="py-3 px-4 font-medium">Score</th>
                      <th className="py-3 px-4 font-medium">Kills</th>
                      <th className="py-3 px-4 font-medium">Wave</th>
                      <th className="py-3 px-4 font-medium">Accuracy</th>
                      <th className="py-3 px-4 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {progress.scoreboard.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-800/35">
                        <td className="py-3 px-4 font-mono-num text-slate-300">#{idx + 1}</td>
                        <td className="py-3 px-4 text-white font-medium">
                          {row.mode === 'mission' && row.missionId ? `Mission ${row.missionId}` : row.mode.toUpperCase()}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[#F59E0B] font-semibold">{row.score}</td>
                        <td className="py-3 px-4 font-mono-num text-slate-200">{row.kills}</td>
                        <td className="py-3 px-4 font-mono-num text-slate-200">{row.wave}</td>
                        <td className="py-3 px-4 font-mono-num text-slate-300">{row.accuracy}%</td>
                        <td className={`py-3 px-4 text-xs font-semibold ${row.victory ? 'text-emerald-400' : 'text-slate-400'}`}>
                          {row.victory ? 'Victory' : 'Ended'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {screen === 'settings' && (
          <div className="pointer-events-auto flex-1 min-h-0 flex flex-col max-w-3xl w-full mx-auto pt-2 overflow-y-auto scrollbar-thin pb-6 gap-4">
            <div>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-white">Settings</h2>
              <p className="text-sm text-slate-400 mt-1">Tune graphics fidelity, audio levels, and AR camera controls.</p>
            </div>

            <div className="hud-panel-strong rounded-md p-5 space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-white">Graphics Quality</span>
                  <span className="text-xs text-slate-400">Adjusts shadows & pixel density</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => onUpdateSettings({ graphics: q })}
                      className={`py-2 rounded text-xs font-semibold capitalize cursor-pointer ${
                        progress.settings.graphics === q
                          ? 'bg-[#22D3EE] text-[#070B12]'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-slate-800">
                <label className="block">
                  <span className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" /> Sound Effects
                    </span>
                    <span className="font-mono-num">{Math.round(progress.settings.sfxVolume * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={progress.settings.sfxVolume}
                    onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                    className="w-full accent-[#22D3EE]"
                  />
                </label>

                <label className="block">
                  <span className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                    <span>Music Volume</span>
                    <span className="font-mono-num">{Math.round(progress.settings.musicVolume * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={progress.settings.musicVolume}
                    onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                    className="w-full accent-[#22D3EE]"
                  />
                </label>
              </div>

              <label className="block pt-2 border-t border-slate-800">
                <span className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5" /> Aim Sensitivity
                  </span>
                  <span className="font-mono-num">{progress.settings.sensitivity.toFixed(1)}x</span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={progress.settings.sensitivity}
                  onChange={(e) => onUpdateSettings({ sensitivity: Number(e.target.value) })}
                  className="w-full accent-[#F59E0B]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                {(
                  [
                    { key: 'arCameraPreferred', label: 'Prefer AR Rear Camera', desc: 'Falls back to 3D arena if denied' },
                    { key: 'autoReload', label: 'Auto Reload', desc: 'Reload automatically on empty mag' },
                    { key: 'gyroAim', label: 'Gyroscope Aim (Mobile)', desc: 'Use phone tilt to aim in AR' },
                    { key: 'showDamageNumbers', label: 'Damage Numbers', desc: 'Show floating hit values' },
                  ] as { key: keyof PlayerSettings; label: string; desc: string }[]
                ).map((item) => {
                  const enabled = Boolean(progress.settings[item.key]);
                  return (
                    <button
                      key={item.key}
                      onClick={() => onUpdateSettings({ [item.key]: !enabled })}
                      className="flex items-center justify-between gap-3 p-3 rounded bg-slate-900/75 border border-slate-700/40 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{item.label}</div>
                        <div className="text-[11px] text-slate-400">{item.desc}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          enabled ? 'bg-[#22D3EE] text-[#070B12]' : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {enabled ? 'On' : 'Off'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-400 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#22D3EE]" />
                  <span>Installable WebAR app · Progress saves locally on this device.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <PWAInstallButton variant="settings" />
                  <button
                    onClick={onResetProgress}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold bg-red-950/70 hover:bg-red-900 text-red-200 border border-red-800/60 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Progress
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
