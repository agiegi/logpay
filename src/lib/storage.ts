// localStorage の読み書きと旧データの移行

import { sliceHours, toMinutes, type Rate, type Slice } from './pay';

export type { Rate, Slice };

export type Workplace = {
  id: string;
  name: string;
  payday: number;
  closingDay: number | null;
  defaultWage: number;
  rates: Rate[];
  useTimes: boolean;
};

export type ShiftRecord = {
  id: string;
  workplaceId: string;
  date: string;
  startAt: string | null;
  endAt: string | null;
  breakMin: number;
  hours: number;
  wage: number;
  breakdown: Slice[];
  dailyPay: number;
  createdAt: string;
};

export type Store = {
  schemaVersion: 4;
  workplaces: Workplace[];
  records: ShiftRecord[];
  lastWorkplaceId: string;
};

const KEY = 'logpay_v4';
const KEY_V3 = 'logpay_v3';
const KEY_V2 = 'logpay_v2';
const LEGACY_PAYDAY = 'logpay_payday';
const LEGACY_WAGE = 'logpay_default_wage';
const LEGACY_RECORDS = 'logpay_records';

// 選択が1行に収まる数。読み込みでは超えていても受け入れる
export const MAX_WORKPLACES = 3;
export const MAX_RATES = 3;
export const NAME_MAX = 12;

const DEFAULT_PAYDAY = 10;
const DEFAULT_WAGE = 1100;

// 1-31 に収める。空や数値でなければ既定値
export function clampDay(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(31, Math.max(1, n));
}

// 1円以上に収める。空や数値でなければ既定値
export function clampWage(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return fallback;
  return n;
}

// crypto.randomUUID は https か localhost でしか使えない
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// 足した直後に深夜の割増が入っているようにしておく
export function newRate(baseWage: number): Rate {
  return { id: newId(), from: '22:00', to: '05:00', wage: Math.floor(baseWage * 1.25) };
}

export function newWorkplace(name = ''): Workplace {
  return {
    id: newId(),
    name: name.slice(0, NAME_MAX),
    payday: DEFAULT_PAYDAY,
    closingDay: null,
    defaultWage: DEFAULT_WAGE,
    rates: [],
    useTimes: false,
  };
}

// 日付降順, 同じ日は登録が新しい順
export function sortRecords(records: ShiftRecord[]): ShiftRecord[] {
  return [...records].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
  );
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = toMinutes(value);
  if (m === null) return null;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function cleanName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, NAME_MAX) : '';
}

function parseRate(value: unknown): Rate | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  const from = parseTime(r.from);
  const to = parseTime(r.to);
  if (from === null || to === null || from === to) return null;
  return {
    id: typeof r.id === 'string' && r.id !== '' ? r.id : newId(),
    from,
    to,
    wage: clampWage(r.wage, DEFAULT_WAGE),
  };
}

// v2 の settings も同じ形なので, そのまま勤務先として読める
function parseWorkplace(value: unknown): Workplace | null {
  if (typeof value !== 'object' || value === null) return null;
  const w = value as Record<string, unknown>;

  const rates: Rate[] = [];
  if (Array.isArray(w.rates)) {
    for (const r of w.rates) {
      const rate = parseRate(r);
      if (rate !== null) rates.push(rate);
    }
  }

  return {
    id: typeof w.id === 'string' && w.id !== '' ? w.id : newId(),
    name: cleanName(w.name),
    payday: clampDay(w.payday, DEFAULT_PAYDAY),
    closingDay:
      w.closingDay === null || w.closingDay === undefined ? null : clampDay(w.closingDay, 31),
    defaultWage: clampWage(w.defaultWage, DEFAULT_WAGE),
    rates,
    useTimes: w.useTimes === true,
  };
}

function parseBreakdown(value: unknown): Slice[] {
  if (!Array.isArray(value)) return [];
  const out: Slice[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const s = item as Record<string, unknown>;
    const wage = Math.floor(Number(s.wage));
    const minutes = Math.round(Number(s.minutes));
    if (!Number.isFinite(wage) || wage <= 0) continue;
    if (!Number.isFinite(minutes) || minutes <= 0) continue;
    out.push({ wage, minutes });
  }
  return out;
}

// 壊れた要素は捨て, 足りない項目は補う
function parseRecord(value: unknown, ids: Set<string>, fallback: string): ShiftRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (!isDateString(r.date)) return null;

  const hours = Number(r.hours);
  const wage = Math.floor(Number(r.wage));
  if (!Number.isFinite(hours) || hours <= 0) return null;
  if (!Number.isFinite(wage) || wage <= 0) return null;

  const stored = Math.floor(Number(r.dailyPay));
  const dailyPay = Number.isFinite(stored) && stored >= 0 ? stored : Math.floor(hours * wage);

  // 内訳が無い古い記録は, 時給ひとつ分として作る。金額は動かさない
  const parsed = parseBreakdown(r.breakdown);
  const breakdown = parsed.length > 0 ? parsed : sliceHours(hours, wage);

  const breakMin = Math.round(Number(r.breakMin));

  return {
    id: typeof r.id === 'string' && r.id !== '' ? r.id : newId(),
    // 知らない勤務先を指していたら最初の勤務先に寄せる
    workplaceId:
      typeof r.workplaceId === 'string' && ids.has(r.workplaceId) ? r.workplaceId : fallback,
    date: r.date,
    startAt: parseTime(r.startAt),
    endAt: parseTime(r.endAt),
    breakMin: Number.isFinite(breakMin) && breakMin > 0 ? breakMin : 0,
    hours,
    wage,
    breakdown,
    dailyPay,
    createdAt:
      typeof r.createdAt === 'string' && r.createdAt !== ''
        ? r.createdAt
        : `${r.date}T00:00:00.000Z`,
  };
}

function parseRecords(value: unknown, ids: Set<string>, fallback: string): ShiftRecord[] {
  if (!Array.isArray(value)) return [];
  const parsed: ShiftRecord[] = [];
  for (const item of value) {
    const record = parseRecord(item, ids, fallback);
    if (record !== null) parsed.push(record);
  }
  return sortRecords(parsed);
}

function readWorkplaces(s: Record<string, unknown>): Workplace[] {
  const out: Workplace[] = [];
  const seen = new Set<string>();

  const push = (w: Workplace | null) => {
    if (w === null) return;
    const safe = seen.has(w.id) ? { ...w, id: newId() } : w;
    seen.add(safe.id);
    out.push(safe);
  };

  if (Array.isArray(s.workplaces)) {
    for (const w of s.workplaces) push(parseWorkplace(w));
  }
  // v2 は settings に1件分が入っている
  if (out.length === 0) push(parseWorkplace(s.settings));
  if (out.length === 0) push(newWorkplace());

  return out;
}

// v4 でも v3 でも v2 でも読める。勤務先は必ず1つ以上になる
export function parseStore(value: unknown): Store | null {
  if (typeof value !== 'object' || value === null) return null;
  const s = value as Record<string, unknown>;

  const workplaces = readWorkplaces(s);
  const ids = new Set(workplaces.map((w) => w.id));
  const fallback = workplaces[0].id;
  const records = parseRecords(s.records, ids, fallback);

  const last =
    typeof s.lastWorkplaceId === 'string' && ids.has(s.lastWorkplaceId)
      ? s.lastWorkplaceId
      : fallback;

  return { schemaVersion: 4, workplaces, records, lastWorkplaceId: last };
}

// 壊れた JSON でも起動できるように囲む
function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw);
  } catch {
    // 読めないデータは無かったものとして扱う
    return undefined;
  }
}

function emptyStore(): Store {
  const wp = newWorkplace();
  return { schemaVersion: 4, workplaces: [wp], records: [], lastWorkplaceId: wp.id };
}

function loadLegacy(): Store | null {
  let payday: string | null = null;
  let wage: string | null = null;
  try {
    payday = localStorage.getItem(LEGACY_PAYDAY);
    wage = localStorage.getItem(LEGACY_WAGE);
  } catch {
    return null;
  }

  const raw = readJson(LEGACY_RECORDS);
  const wp: Workplace = {
    ...newWorkplace(),
    payday: clampDay(payday, DEFAULT_PAYDAY),
    defaultWage: clampWage(wage, DEFAULT_WAGE),
  };
  const records = parseRecords(raw, new Set([wp.id]), wp.id);
  if (payday === null && wage === null && records.length === 0) return null;

  return { schemaVersion: 4, workplaces: [wp], records, lastWorkplaceId: wp.id };
}

// 旧キーは消さずに残す（戻せるように）
export function loadStore(): Store {
  for (const key of [KEY, KEY_V3, KEY_V2]) {
    const store = parseStore(readJson(key));
    if (store !== null) {
      if (key !== KEY) saveStore(store);
      return store;
    }
  }

  const legacy = loadLegacy();
  if (legacy !== null) {
    saveStore(legacy);
    return legacy;
  }

  return emptyStore();
}

export function saveStore(store: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // 容量超過やプライベートモードでは保存できない
  }
}

// 名前が空のときの出し方。勤務先が2つ以上のときしか使わない
export function displayName(workplace: Workplace, index: number): string {
  return workplace.name !== '' ? workplace.name : `勤務先${index + 1}`;
}
