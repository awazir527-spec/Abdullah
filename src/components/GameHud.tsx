import React from 'react';
import {
  Camera,
  ChevronRight,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCw,
  Shield,
  Star,
} from 'lucide-react';
import { WEAPON_MAP, WEAPONS } from '../game/data';
import { HudSnapshot, WeaponId } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  unlockedWeapons: WeaponId[];
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onNextMission: () => void;
  onReturnMenu: () => void;
  onConfirmAnchor: () => void;
  onFireStart: () => void;
  onFireEnd: () => void;
  onReload: () => void;
  onSwitchWeapon: (id: WeaponId) => void;
  onLockPointer: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  unlockedWeapons,
  onPause,
  onResume,
  onRestart,
  onNextMission,
  onReturnMenu,
  onConfirmAnchor,
  onFireStart,
  onFireEnd,
  onReload,
  onSwitchWeapon,
  onLockPointer,
}) => {
  const activeWeapon = WEAPON_MAP[hud.weaponId];
  const hpPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100));
  const lowHp = hpPct <= 28;
  const hasNextMission = hud.mode === 'mission' && hud.missionId !== null && hud.missionId < 20;

  return (
    <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
      {/* Damage edge flash */}
      {hud.damageFlashTick > 0 && (
        <div
          key={`dmg-${hud.damageFlashTick}`}
          className="animate-damage-vignette absolute inset-0 border-[14px] border-red-500/70 pointer-events-none"
        />
      )}

      {/* Floating Damage Numbers */}
      {hud.floatingDamages.map((fd) => (
        <div
          key={fd.id}
          className={`animate-damage-float absolute font-mono-num font-bold text-sm pointer-events-none ${
            fd.crit ? 'text-[#FBBF24] text-base' : 'text-white'
          }`}
          style={{ left: `${fd.x}%`, top: `${fd.y}%` }}
        >
          {fd.crit ? `${fd.amount}!` : fd.amount}
        </div>
      ))}

      {/* Top Combat Bar */}
      <div className="absolute top-0 left-0 right-0 p-3 md:p-5 flex items-start justify-between gap-3">
        {/* Left: Health & Shield */}
        <div className="hud-panel rounded-md px-3.5 py-2.5 min-w-[175px] sm:min-w-[215px]">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className={`inline-flex items-center gap-1 font-semibold ${lowHp ? 'text-red-400' : 'text-slate-200'}`}>
              <Heart className="w-3 h-3" /> Health
            </span>
            <span className="font-mono-num font-bold text-white">
              {hud.health}/{hud.maxHealth}
            </span>
          </div>
          <div className="h-2 bg-slate-800 rounded overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${lowHp ? 'bg-red-500' : 'bg-emerald-400'}`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] mt-1.5 mb-0.5">
            <span className="inline-flex items-center gap-1 text-[#22D3EE] font-medium">
              <Shield className="w-3 h-3" /> Shield
            </span>
            <span className="font-mono-num text-slate-300">{hud.shield}</span>
          </div>
          <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
            <div
              className="h-full bg-[#22D3EE] transition-all duration-150"
              style={{ width: `${shieldPct}%` }}
            />
          </div>
        </div>

        {/* Center: Wave & Objective */}
        <div className="hidden sm:flex flex-col items-center text-center hud-panel rounded-md px-4 py-2 max-w-sm">
          <div className="font-display text-xs font-bold text-[#22D3EE] tracking-wide">
            {hud.missionTitle} · Wave {hud.wave}
            {hud.totalWaves < 99 ? `/${hud.totalWaves}` : ''}
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5 truncate max-w-xs">
            {hud.enemiesRemaining} hostile{hud.enemiesRemaining === 1 ? '' : 's'} remaining
          </div>
        </div>

        {/* Right: Score & Pause */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="hud-panel rounded-md px-3.5 py-2 text-right">
            <div className="font-mono-num text-base font-bold text-[#F59E0B] leading-tight">
              {hud.score}
            </div>
            <div className="text-[10px] text-slate-400 font-mono-num">
              {hud.combo > 1 ? `Combo x${hud.combo}` : `Kills ${hud.enemiesKilled}`}
            </div>
          </div>
          <button
            onClick={onPause}
            aria-label="Pause Game"
            className="hud-panel w-11 h-11 rounded-md flex items-center justify-center text-white hover:border-[#22D3EE]/60 cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Boss Health Bar */}
      {hud.bossName && hud.bossHealth > 0 && hud.phase === 'active' && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[min(440px,86vw)] hud-panel-strong rounded-md px-4 py-2">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-display font-bold text-red-400">{hud.bossName}</span>
            <span className="font-mono-num text-white">
              {hud.bossHealth} / {hud.bossMaxHealth}
            </span>
          </div>
          <div className="h-2.5 bg-slate-900 rounded overflow-hidden">
            <div
              className="h-full bg-red-500 transition-all duration-100"
              style={{ width: `${Math.max(0, (hud.bossHealth / Math.max(1, hud.bossMaxHealth)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Off-Screen Enemy Directional Indicator Arc */}
      {hud.phase === 'active' &&
        hud.indicators.map((ind) => {
          if (Math.abs(ind.angleDeg) < 28) return null;
          const rad = ((ind.angleDeg - 90) * Math.PI) / 180;
          const rx = Math.cos(rad) * 115;
          const ry = Math.sin(rad) * 85;
          return (
            <div
              key={ind.id}
              className="absolute left-1/2 top-1/2 pointer-events-none"
              style={{ transform: `translate(${rx}px, ${ry}px)` }}
            >
              <div
                className={`w-2.5 h-2.5 rotate-45 border-t-2 border-r-2 ${
                  ind.isBoss ? 'border-red-500 scale-125' : 'border-[#F59E0B]'
                }`}
                style={{ transform: `rotate(${ind.angleDeg - 45}deg)` }}
              />
            </div>
          );
        })}

      {/* Center Dynamic Reticle & Hit Marker */}
      {hud.phase === 'active' && (
        <div
          onClick={onLockPointer}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
        >
          <div className="relative w-10 h-10 flex items-center justify-center">
            <span className="absolute top-0 w-[2px] h-2.5 bg-white/85" />
            <span className="absolute bottom-0 w-[2px] h-2.5 bg-white/85" />
            <span className="absolute left-0 h-[2px] w-2.5 bg-white/85" />
            <span className="absolute right-0 h-[2px] w-2.5 bg-white/85" />
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: activeWeapon.beamColor }}
            />
          </div>

          {hud.hitMarkerTick > 0 && (
            <div
              key={`hm-${hud.hitMarkerTick}`}
              className="animate-hitmarker absolute left-1/2 top-1/2 w-8 h-8 pointer-events-none"
            >
              <Crosshair className={`w-8 h-8 rotate-45 ${hud.hitMarkerCrit ? 'text-[#FBBF24]' : 'text-white'}`} />
            </div>
          )}

          {hud.reloading && (
            <div className="absolute top-12 hud-panel rounded px-3 py-1 text-[11px] font-mono-num text-[#22D3EE] whitespace-nowrap">
              Reloading {Math.round(hud.reloadProgress * 100)}%
            </div>
          )}
        </div>
      )}

      {/* AR Surface Placement Prompt */}
      {hud.phase === 'placing' && (
        <div className="absolute inset-x-0 bottom-20 flex flex-col items-center gap-3 px-4 pointer-events-auto">
          <div className="hud-panel-strong rounded-md px-5 py-4 text-center max-w-sm">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#22D3EE] mb-1">
              <Camera className="w-4 h-4" />
              {hud.arStatus === 'active'
                ? 'Live Camera Surface Ready'
                : hud.arStatus === 'initializing'
                  ? 'Requesting Camera Access...'
                  : '3D Tactical Arena Active'}
            </div>
            <p className="text-xs text-slate-300">
              {hud.arError
                ? hud.arError
                : 'Aim at a flat floor or table surface, then tap Anchor Arena to spawn enemies.'}
            </p>
            <button
              onClick={onConfirmAnchor}
              className="mt-3.5 w-full py-2.5 px-5 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] font-semibold text-sm cursor-pointer"
            >
              Anchor Arena & Start
            </button>
          </div>
        </div>
      )}

      {/* Bottom Combat Dock: Weapons, Ammo, Touch Fire/Reload */}
      {hud.phase === 'active' && (
        <div className="absolute bottom-0 left-0 right-0 p-3 md:p-5 flex items-end justify-between gap-3">
          {/* Left: Reload + Switcher */}
          <div className="flex flex-col gap-2 pointer-events-auto">
            <div className="hidden md:flex items-center gap-1.5">
              {WEAPONS.map((w, idx) => {
                const unlocked = unlockedWeapons.includes(w.id);
                if (!unlocked) return null;
                const active = hud.weaponId === w.id;
                return (
                  <button
                    key={w.id}
                    onClick={() => onSwitchWeapon(w.id)}
                    className={`px-2.5 py-1.5 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#22D3EE] text-[#070B12]'
                        : 'hud-panel text-slate-300 hover:text-white'
                    }`}
                  >
                    {idx + 1}. {w.name.split(' ')[0]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onReload}
                className="hud-panel h-12 px-4 rounded-md inline-flex items-center gap-2 text-xs font-semibold text-white hover:border-[#22D3EE]/60 cursor-pointer"
              >
                <RotateCw className={`w-4 h-4 ${hud.reloading ? 'animate-spin text-[#22D3EE]' : ''}`} />
                Reload
              </button>
              <div className="hidden lg:block text-[11px] text-slate-300 hud-panel rounded-md px-3 py-2">
                Drag or click to aim · Space / Button to fire · WASD to move
              </div>
            </div>
          </div>

          {/* Right: Ammo Counter + Mobile-friendly Fire Button */}
          <div className="flex items-end gap-3 pointer-events-auto">
            <div className="hud-panel rounded-md px-4 py-2.5 text-right min-w-[116px]">
              <div className="text-[11px] text-slate-400 truncate max-w-[130px]">{activeWeapon.name}</div>
              <div className="font-mono-num text-2xl font-bold text-white leading-tight">
                {hud.ammo}
                <span className="text-sm font-medium text-slate-400"> / {hud.reserveAmmo}</span>
              </div>
            </div>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onFireStart();
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onFireEnd();
              }}
              onPointerLeave={onFireEnd}
              onPointerCancel={onFireEnd}
              className="w-16 h-16 md:w-18 md:h-18 rounded-full bg-[#F59E0B] active:bg-[#FBBF24] text-[#070B12] font-display font-bold text-xs tracking-wide border-2 border-[#FEF3C7]/70 flex items-center justify-center shadow-lg cursor-pointer select-none"
            >
              FIRE
            </button>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 bg-[#04070D]/75 flex items-center justify-center p-4 pointer-events-auto">
          <div className="hud-panel-strong rounded-md p-6 w-full max-w-sm text-center space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <p className="text-xs text-slate-400">
              {hud.missionTitle} · Score {hud.score} · Kills {hud.enemiesKilled}
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                onClick={onResume}
                className="w-full py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" /> Resume
              </button>
              <button
                onClick={onRestart}
                className="w-full py-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer"
              >
                Restart
              </button>
              <button
                onClick={onReturnMenu}
                className="w-full py-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold text-sm cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <div className="absolute inset-0 bg-[#04070D]/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="hud-panel-strong rounded-md p-6 w-full max-w-md text-center space-y-4">
            <div>
              <p className={`text-xs font-semibold tracking-wider uppercase ${hud.phase === 'victory' ? 'text-emerald-400' : 'text-red-400'}`}>
                {hud.phase === 'victory' ? 'Operation Complete' : 'Operation Failed'}
              </p>
              <h2 className="font-display text-3xl font-bold text-white mt-1">
                {hud.phase === 'victory' ? 'Victory' : 'Game Over'}
              </h2>
              {hud.phase === 'victory' && (
                <div className="flex items-center justify-center gap-1 mt-2 text-[#F59E0B]">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-6 h-6 ${s <= hud.starsEarned ? 'fill-current' : 'text-slate-700'}`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-900/80 rounded p-3">
              <div>
                <div className="font-mono-num text-lg font-bold text-[#F59E0B]">{hud.score}</div>
                <div className="text-[11px] text-slate-400">Score</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-white">{hud.enemiesKilled}</div>
                <div className="text-[11px] text-slate-400">Kills</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-white">{hud.accuracy}%</div>
                <div className="text-[11px] text-slate-400">Accuracy</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-[#22D3EE]">+{hud.earnedCoins}</div>
                <div className="text-[11px] text-slate-400">Coins</div>
              </div>
            </div>

            <p className="text-xs text-slate-300 font-mono-num">
              +{hud.earnedXp} XP · {hud.headshots} critical hits · {hud.elapsedSeconds}s elapsed
            </p>

            {hud.unlockedWeaponReward && (
              <div className="rounded bg-[#22D3EE]/15 border border-[#22D3EE]/40 p-2.5 text-xs text-[#22D3EE] font-semibold">
                New Weapon Unlocked: {WEAPON_MAP[hud.unlockedWeaponReward].name}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {hud.phase === 'victory' && hasNextMission && (
                <button
                  onClick={onNextMission}
                  className="flex-1 py-2.5 px-4 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] font-semibold text-sm inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  Next Mission <ChevronRight className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={onRestart}
                className="flex-1 py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer"
              >
                {hud.phase === 'victory' ? 'Replay' : 'Retry'}
              </button>
              <button
                onClick={onReturnMenu}
                className="flex-1 py-2.5 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold text-sm cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
