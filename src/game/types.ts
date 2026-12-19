export type WeaponId = 'laser_gun' | 'plasma_rifle' | 'energy_blaster' | 'sniper_rail' | 'heavy_pulse';
export type EnemyType = 'alien_robot' | 'flying_drone' | 'combat_robot' | 'boss_titan';
export type GameMode = 'survival' | 'mission' | 'endless' | 'boss' | 'training';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ScreenId = 'menu' | 'missions' | 'weapons' | 'profile' | 'scoreboard' | 'settings' | 'playing';
export type MatchPhase = 'placing' | 'active' | 'paused' | 'victory' | 'gameover';
export type ArStatus = 'off' | 'initializing' | 'active' | 'unavailable';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  role: string;
  baseDamage: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveAmmo: number;
  reloadTime: number; // seconds
  recoilKick: number;
  spread: number;
  range: number;
  projectileSpeed: number;
  beamColor: string;
  accentColor: string;
  automatic: boolean;
  pellets: number;
  critMultiplier: number;
  unlockCost: number;
  unlockMission?: number;
  upgradeCostBase: number;
  description: string;
}

export interface EnemyDef {
  type: EnemyType;
  name: string;
  baseHealth: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  scoreValue: number;
  coinDrop: number;
  xpDrop: number;
  flyingHeight: number;
  scale: number;
  primaryColor: string;
  accentColor: string;
}

export interface MissionDef {
  id: number;
  title: string;
  sector: string;
  objective: string;
  waves: { enemy: EnemyType; count: number }[];
  difficulty: number;
  rewardCoins: number;
  rewardXp: number;
  unlockWeaponId?: WeaponId;
  isBossMission: boolean;
}

export interface OperativeDef {
  id: string;
  name: string;
  role: string;
  bonusLabel: string;
  healthBonus: number;
  damageBonusPct: number;
  reloadBonusPct: number;
  unlockCost: number;
  unlockLevel: number;
  accentColor: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  goal: number;
  metric: 'kills' | 'missions' | 'bossKills' | 'headshots' | 'waves' | 'upgrades' | 'score';
}

export interface ScoreRecord {
  id: string;
  date: string;
  mode: GameMode;
  missionId?: number;
  score: number;
  kills: number;
  wave: number;
  accuracy: number;
  victory: boolean;
  operativeName: string;
}

export interface WeaponUpgradeState {
  damageLvl: number;
  fireRateLvl: number;
  magLvl: number;
  reloadLvl: number;
}

export interface PlayerSettings {
  graphics: GraphicsQuality;
  sfxVolume: number;
  musicVolume: number;
  sensitivity: number;
  arCameraPreferred: boolean;
  autoReload: boolean;
  gyroAim: boolean;
  showDamageNumbers: boolean;
}

export interface PlayerProgress {
  callsign: string;
  level: number;
  xp: number;
  coins: number;
  selectedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  weaponUpgrades: Record<WeaponId, WeaponUpgradeState>;
  selectedOperative: string;
  unlockedOperatives: string[];
  completedMissions: Record<number, { stars: number; bestScore: number }>;
  claimedAchievements: string[];
  stats: {
    totalKills: number;
    totalHeadshots: number;
    totalBossKills: number;
    totalShotsFired: number;
    totalShotsHit: number;
    highestWave: number;
    highestScore: number;
    totalUpgrades: number;
    matchesPlayed: number;
  };
  scoreboard: ScoreRecord[];
  settings: PlayerSettings;
}

export interface EnemyIndicator {
  id: number;
  angleDeg: number; // relative to camera forward (-180..180)
  distance: number;
  isBoss: boolean;
}

export interface FloatingDamage {
  id: number;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  amount: number;
  crit: boolean;
}

export interface HudSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  missionId: number | null;
  missionTitle: string;
  objectiveText: string;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  score: number;
  combo: number;
  wave: number;
  totalWaves: number;
  enemiesRemaining: number;
  enemiesKilled: number;
  bossName: string | null;
  bossHealth: number;
  bossMaxHealth: number;
  weaponId: WeaponId;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number; // 0..1
  hitMarkerTick: number;
  hitMarkerCrit: boolean;
  damageFlashTick: number;
  indicators: EnemyIndicator[];
  floatingDamages: FloatingDamage[];
  arStatus: ArStatus;
  arError: string | null;
  anchorPlaced: boolean;
  accuracy: number;
  elapsedSeconds: number;
  earnedCoins: number;
  earnedXp: number;
  starsEarned: number;
  unlockedWeaponReward: WeaponId | null;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  bossKills: number;
  fps: number;
}
