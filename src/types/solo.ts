export type SoloRaiderKind = 'scout' | 'bruiser' | 'breaker' | 'boss';

export interface SoloWaveState {
  active: boolean;
  wave: number;
  phase: 'prep' | 'combat' | 'intermission';
  timerRemainingMs: number;
  enemiesRemaining: number;
  enemiesTotal: number;
  kills: number;
  score: number;
  combo: number;
  comboRemainingMs: number;
  bestWave: number;
  bestScore: number;
  isNewRecord: boolean;
  eventText: string;
  eventUntil: number;
  bossAlive: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
}

export interface SoloRecords {
  bestWave: number;
  bestScore: number;
  totalKills: number;
  runs: number;
}

const SOLO_RECORDS_KEY = 'bw_solo_records_v1';

export function loadSoloRecords(): SoloRecords {
  try {
    const raw = localStorage.getItem(SOLO_RECORDS_KEY);
    if (!raw) return { bestWave: 0, bestScore: 0, totalKills: 0, runs: 0 };
    const parsed = JSON.parse(raw) as Partial<SoloRecords>;
    return {
      bestWave: Math.max(0, Math.floor(Number(parsed.bestWave) || 0)),
      bestScore: Math.max(0, Math.floor(Number(parsed.bestScore) || 0)),
      totalKills: Math.max(0, Math.floor(Number(parsed.totalKills) || 0)),
      runs: Math.max(0, Math.floor(Number(parsed.runs) || 0)),
    };
  } catch {
    return { bestWave: 0, bestScore: 0, totalKills: 0, runs: 0 };
  }
}

export function saveSoloRunResult(wave: number, score: number, kills: number): {
  records: SoloRecords;
  isNewRecord: boolean;
} {
  const prev = loadSoloRecords();
  const safeWave = Math.max(1, Math.floor(wave));
  const safeScore = Math.max(0, Math.floor(score));
  const safeKills = Math.max(0, Math.floor(kills));
  const isNewRecord = safeWave > prev.bestWave || safeScore > prev.bestScore;
  const next: SoloRecords = {
    bestWave: Math.max(prev.bestWave, safeWave),
    bestScore: Math.max(prev.bestScore, safeScore),
    totalKills: prev.totalKills + safeKills,
    runs: prev.runs + 1,
  };
  try {
    localStorage.setItem(SOLO_RECORDS_KEY, JSON.stringify(next));
  } catch {}
  return { records: next, isNewRecord };
}

export function createIdleSoloState(): SoloWaveState {
  const records = loadSoloRecords();
  return {
    active: false,
    wave: 0,
    phase: 'prep',
    timerRemainingMs: 0,
    enemiesRemaining: 0,
    enemiesTotal: 0,
    kills: 0,
    score: 0,
    combo: 0,
    comboRemainingMs: 0,
    bestWave: records.bestWave,
    bestScore: records.bestScore,
    isNewRecord: false,
    eventText: '',
    eventUntil: 0,
    bossAlive: false,
    bossHp: 0,
    bossMaxHp: 0,
    bossName: '',
  };
}
