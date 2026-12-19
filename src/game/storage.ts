import { PlayerProgress, ScoreRecord, WeaponId, WeaponUpgradeState } from './types';

const STORAGE_KEY = 'light_wars_ar_abdullah_v1';

const DEFAULT_UPGRADE: WeaponUpgradeState = {
  damageLvl: 0,
  fireRateLvl: 0,
  magLvl: 0,
  reloadLvl: 0,
};

export function createDefaultProgress(): PlayerProgress {
  return {
    callsign: 'Abdullah',
    level: 1,
    xp: 0,
    coins: 250,
    selectedWeapon: 'laser_gun',
    unlockedWeapons: ['laser_gun'],
    weaponUpgrades: {
      laser_gun: { ...DEFAULT_UPGRADE },
      plasma_rifle: { ...DEFAULT_UPGRADE },
      energy_blaster: { ...DEFAULT_UPGRADE },
      sniper_rail: { ...DEFAULT_UPGRADE },
      heavy_pulse: { ...DEFAULT_UPGRADE },
    },
    selectedOperative: 'abdullah_vanguard',
    unlockedOperatives: ['abdullah_vanguard'],
    completedMissions: {},
    claimedAchievements: [],
    stats: {
      totalKills: 0,
      totalHeadshots: 0,
      totalBossKills: 0,
      totalShotsFired: 0,
      totalShotsHit: 0,
      highestWave: 0,
      highestScore: 0,
      totalUpgrades: 0,
      matchesPlayed: 0,
    },
    scoreboard: [],
    settings: {
      graphics: 'high',
      sfxVolume: 0.75,
      musicVolume: 0.35,
      sensitivity: 1.0,
      arCameraPreferred: true,
      autoReload: true,
      gyroAim: false,
      showDamageNumbers: true,
    },
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = createDefaultProgress();
    return {
      ...defaults,
      ...parsed,
      weaponUpgrades: {
        ...defaults.weaponUpgrades,
        ...(parsed.weaponUpgrades ?? {}),
      },
      stats: {
        ...defaults.stats,
        ...(parsed.stats ?? {}),
      },
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
      scoreboard: Array.isArray(parsed.scoreboard) ? parsed.scoreboard.slice(0, 25) : [],
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
        ? Array.from(new Set<WeaponId>(['laser_gun', ...parsed.unlockedWeapons]))
        : defaults.unlockedWeapons,
      unlockedOperatives: Array.isArray(parsed.unlockedOperatives) && parsed.unlockedOperatives.length > 0
        ? Array.from(new Set(['abdullah_vanguard', ...parsed.unlockedOperatives]))
        : defaults.unlockedOperatives,
      completedMissions: parsed.completedMissions ?? {},
      claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

export function appendScoreRecord(progress: PlayerProgress, record: ScoreRecord): ScoreRecord[] {
  return [record, ...progress.scoreboard]
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);
}

export function resetProgress(): PlayerProgress {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}
