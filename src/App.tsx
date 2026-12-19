/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MenuOverlay } from './components/MenuOverlay';
import { GameHud } from './components/GameHud';
import { soundEngine } from './game/audio';
import { ACHIEVEMENTS, OPERATIVES, WEAPON_MAP, xpForLevel } from './game/data';
import { LightWarsEngine } from './game/engine';
import { appendScoreRecord, loadProgress, resetProgress, saveProgress } from './game/storage';
import {
  ArStatus,
  GameMode,
  HudSnapshot,
  PlayerProgress,
  PlayerSettings,
  ScreenId,
  WeaponId,
  WeaponUpgradeState,
} from './game/types';

function upgradeCost(base: number, lvl: number): number {
  return Math.round(base * Math.pow(1.45, lvl));
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<LightWarsEngine | null>(null);
  const lastMatchConfigRef = useRef<{ mode: GameMode; missionId: number | null; useAr: boolean }>({
    mode: 'survival',
    missionId: null,
    useAr: false,
  });

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  progressRef.current = progress;

  const [screen, setScreen] = useState<ScreenId>('menu');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [arStatus, setArStatus] = useState<ArStatus>('off');
  const [contextLost, setContextLost] = useState(false);

  const commitProgress = useCallback((updater: (prev: PlayerProgress) => PlayerProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      progressRef.current = next;
      saveProgress(next);
      engineRef.current?.updateProgress(next);
      return next;
    });
  }, []);

  const handleMatchEnd = useCallback(
    (summary: HudSnapshot) => {
      commitProgress((prev) => {
        let level = prev.level;
        let xp = prev.xp + summary.earnedXp;
        while (xp >= xpForLevel(level)) {
          xp -= xpForLevel(level);
          level++;
        }

        const unlockedWeapons =
          summary.unlockedWeaponReward && !prev.unlockedWeapons.includes(summary.unlockedWeaponReward)
            ? [...prev.unlockedWeapons, summary.unlockedWeaponReward]
            : prev.unlockedWeapons;

        const completedMissions = { ...prev.completedMissions };
        if (summary.phase === 'victory' && summary.mode === 'mission' && summary.missionId !== null) {
          const existing = completedMissions[summary.missionId];
          completedMissions[summary.missionId] = {
            stars: Math.max(existing?.stars ?? 0, summary.starsEarned),
            bestScore: Math.max(existing?.bestScore ?? 0, summary.score),
          };
        }

        const activeOp = OPERATIVES.find((o) => o.id === prev.selectedOperative) ?? OPERATIVES[0];
        const scoreboard = appendScoreRecord(prev, {
          id: `${Date.now()}`,
          date: new Date().toISOString().slice(0, 10),
          mode: summary.mode,
          missionId: summary.missionId ?? undefined,
          score: summary.score,
          kills: summary.enemiesKilled,
          wave: summary.wave,
          accuracy: summary.accuracy,
          victory: summary.phase === 'victory',
          operativeName: activeOp.name,
        });

        return {
          ...prev,
          level,
          xp,
          coins: prev.coins + summary.earnedCoins,
          unlockedWeapons,
          completedMissions,
          scoreboard,
          stats: {
            totalKills: prev.stats.totalKills + summary.enemiesKilled,
            totalHeadshots: prev.stats.totalHeadshots + summary.headshots,
            totalBossKills: prev.stats.totalBossKills + summary.bossKills,
            totalShotsFired: prev.stats.totalShotsFired + summary.shotsFired,
            totalShotsHit: prev.stats.totalShotsHit + summary.shotsHit,
            highestWave: Math.max(prev.stats.highestWave, summary.wave),
            highestScore: Math.max(prev.stats.highestScore, summary.score),
            totalUpgrades: prev.stats.totalUpgrades,
            matchesPlayed: prev.stats.matchesPlayed + 1,
          },
        };
      });
    },
    [commitProgress],
  );

  // Mount Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new LightWarsEngine(mount, progressRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd: handleMatchEnd,
      onArStreamChange: (stream, status) => {
        setArStatus(status);
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          if (stream) {
            void video.play().catch(() => {});
          }
        }
      },
      onContextLost: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;
    soundEngine.setVolumes(progressRef.current.settings.sfxVolume, progressRef.current.settings.musicVolume);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMatchEnd]);

  const handleNavigate = (next: ScreenId) => {
    soundEngine.playUiClick();
    setScreen(next);
  };

  const handleStartMode = (mode: GameMode, missionId: number | null, useAr: boolean) => {
    soundEngine.playUiClick();
    lastMatchConfigRef.current = { mode, missionId, useAr };
    setScreen('playing');
    engineRef.current?.startMatch(mode, missionId, useAr);
  };

  const handleReturnMenu = () => {
    soundEngine.playUiClick();
    engineRef.current?.returnToMenu();
    setScreen('menu');
  };

  const handleRestart = () => {
    const cfg = lastMatchConfigRef.current;
    handleStartMode(cfg.mode, cfg.missionId, cfg.useAr);
  };

  const handleNextMission = () => {
    const currentId = hud?.missionId ?? lastMatchConfigRef.current.missionId ?? 1;
    const nextId = Math.min(20, currentId + 1);
    handleStartMode('mission', nextId, lastMatchConfigRef.current.useAr);
  };

  const handleEquipWeapon = (id: WeaponId) => {
    if (!progress.unlockedWeapons.includes(id)) return;
    soundEngine.playUiClick();
    commitProgress((prev) => ({ ...prev, selectedWeapon: id }));
    engineRef.current?.equipWeapon(id, false);
  };

  const handleUnlockWeapon = (id: WeaponId) => {
    const def = WEAPON_MAP[id];
    commitProgress((prev) => {
      if (prev.unlockedWeapons.includes(id) || prev.coins < def.unlockCost) return prev;
      soundEngine.playUiClick();
      return {
        ...prev,
        coins: prev.coins - def.unlockCost,
        unlockedWeapons: [...prev.unlockedWeapons, id],
        selectedWeapon: id,
      };
    });
  };

  const handleUpgradeWeapon = (id: WeaponId, field: keyof WeaponUpgradeState) => {
    const def = WEAPON_MAP[id];
    commitProgress((prev) => {
      const current = prev.weaponUpgrades[id];
      const lvl = current[field];
      if (!prev.unlockedWeapons.includes(id) || lvl >= 5) return prev;
      const cost = upgradeCost(def.upgradeCostBase, lvl);
      if (prev.coins < cost) return prev;
      soundEngine.playUiClick();
      return {
        ...prev,
        coins: prev.coins - cost,
        weaponUpgrades: {
          ...prev.weaponUpgrades,
          [id]: { ...current, [field]: lvl + 1 },
        },
        stats: {
          ...prev.stats,
          totalUpgrades: prev.stats.totalUpgrades + 1,
        },
      };
    });
  };

  const handleSelectOperative = (id: string) => {
    if (!progress.unlockedOperatives.includes(id)) return;
    soundEngine.playUiClick();
    commitProgress((prev) => ({ ...prev, selectedOperative: id }));
  };

  const handleUnlockOperative = (id: string) => {
    const op = OPERATIVES.find((o) => o.id === id);
    if (!op) return;
    commitProgress((prev) => {
      if (prev.unlockedOperatives.includes(id) || prev.coins < op.unlockCost || prev.level < op.unlockLevel) {
        return prev;
      }
      soundEngine.playUiClick();
      return {
        ...prev,
        coins: prev.coins - op.unlockCost,
        unlockedOperatives: [...prev.unlockedOperatives, id],
        selectedOperative: id,
      };
    });
  };

  const handleClaimAchievement = (id: string) => {
    const ach = ACHIEVEMENTS.find((a) => a.id === id);
    if (!ach) return;
    commitProgress((prev) => {
      if (prev.claimedAchievements.includes(id)) return prev;
      soundEngine.playUiClick();
      return {
        ...prev,
        coins: prev.coins + ach.rewardCoins,
        claimedAchievements: [...prev.claimedAchievements, id],
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<PlayerSettings>) => {
    soundEngine.playUiClick();
    commitProgress((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleUpdateCallsign = (callsign: string) => {
    commitProgress((prev) => ({ ...prev, callsign }));
  };

  const handleResetProgress = () => {
    soundEngine.playUiClick();
    const fresh = resetProgress();
    progressRef.current = fresh;
    setProgress(fresh);
    engineRef.current?.updateProgress(fresh);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070B12]">
      {/* Live AR Camera Rear Video Background */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          arStatus === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 z-10" />

      {/* Subtle left scrim on main menu for WCAG AA legibility */}
      {screen === 'menu' && (
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,11,18,0.88) 0%, rgba(7,11,18,0.52) 45%, rgba(7,11,18,0.12) 100%)',
          }}
        />
      )}

      {/* Dimmer for sub-menus */}
      {screen !== 'menu' && screen !== 'playing' && (
        <div className="absolute inset-0 z-10 bg-[#070B12]/72 pointer-events-none" />
      )}

      {/* Context Lost Recovery Banner */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#070B12]/95 p-6 text-center">
          <div className="hud-panel-strong rounded-md p-6 max-w-sm">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Interrupted</h2>
            <p className="text-sm text-slate-300 mt-2">
              WebGL temporarily lost its rendering context. Reload the page to restore the 3D arena.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-5 py-2.5 rounded-md bg-[#F59E0B] text-[#070B12] font-semibold text-sm cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      )}

      {/* Menus or Active Game HUD */}
      {screen !== 'playing' ? (
        <MenuOverlay
          screen={screen}
          progress={progress}
          onNavigate={handleNavigate}
          onStartMode={handleStartMode}
          onEquipWeapon={handleEquipWeapon}
          onUnlockWeapon={handleUnlockWeapon}
          onUpgradeWeapon={handleUpgradeWeapon}
          onSelectOperative={handleSelectOperative}
          onUnlockOperative={handleUnlockOperative}
          onClaimAchievement={handleClaimAchievement}
          onUpdateSettings={handleUpdateSettings}
          onUpdateCallsign={handleUpdateCallsign}
          onResetProgress={handleResetProgress}
        />
      ) : hud ? (
        <GameHud
          hud={hud}
          unlockedWeapons={progress.unlockedWeapons}
          onPause={() => engineRef.current?.togglePause()}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={handleRestart}
          onNextMission={handleNextMission}
          onReturnMenu={handleReturnMenu}
          onConfirmAnchor={() => engineRef.current?.confirmArAnchor()}
          onFireStart={() => engineRef.current?.setFiring(true)}
          onFireEnd={() => engineRef.current?.setFiring(false)}
          onReload={() => engineRef.current?.triggerReload()}
          onSwitchWeapon={(id) => engineRef.current?.equipWeapon(id)}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
        />
      ) : null}
    </div>
  );
}
