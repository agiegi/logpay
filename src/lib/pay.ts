// 時間帯ごとの時給から, 1日の内訳と金額を出す

export type Rate = {
  id: string;
  from: string;
  to: string;
  wage: number;
};

// 焼き込む内訳。単価ごとの実働の分
export type Slice = {
  wage: number;
  minutes: number;
};

const DAY = 1440;

// "18:00" を 0時からの分にする。読めなければ null
export function toMinutes(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (m === null) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

export function toTime(minutes: number): string {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// 終了が開始より前なら翌日とみなす。
// 同じ時刻は0分か24時間か決まらないので弾く
export function shiftMinutes(startAt: string, endAt: string): number | null {
  const s = toMinutes(startAt);
  const e = toMinutes(endAt);
  if (s === null || e === null || s === e) return null;
  return e > s ? e - s : e + DAY - s;
}

// その分がどの帯に入るか。帯は日をまたぐことがある。先に書いた帯が優先
function wageAt(minuteOfDay: number, baseWage: number, rates: Rate[]): number {
  for (const r of rates) {
    const f = toMinutes(r.from);
    const t = toMinutes(r.to);
    if (f === null || t === null || f === t) continue;
    const inside = f < t ? minuteOfDay >= f && minuteOfDay < t : minuteOfDay >= f || minuteOfDay < t;
    if (inside) return r.wage;
  }
  return baseWage;
}

// 休憩は勤務の真ん中にとったものとして引く
function breakRange(start: number, end: number, breakMin: number): [number, number] {
  const center = (start + end) / 2;
  const half = breakMin / 2;
  return [Math.round(center - half), Math.round(center + half)];
}

// 1分ずつ数える。長くても1440分ほどなので素直に回す
export function sliceShift(
  startAt: string,
  endAt: string,
  breakMin: number,
  baseWage: number,
  rates: Rate[]
): Slice[] | null {
  const start = toMinutes(startAt);
  const span = shiftMinutes(startAt, endAt);
  if (start === null || span === null || span <= 0) return null;
  if (breakMin < 0 || breakMin >= span) return null;

  const end = start + span;
  const [bs, be] = breakRange(start, end, breakMin);

  const byWage = new Map<number, number>();
  for (let m = start; m < end; m++) {
    if (m >= bs && m < be) continue;
    const w = wageAt(((m % DAY) + DAY) % DAY, baseWage, rates);
    byWage.set(w, (byWage.get(w) ?? 0) + 1);
  }

  return [...byWage.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wage, minutes]) => ({ wage, minutes }));
}

// 内訳から金額。分単位で足して, 最後に円を切り捨てる
export function payOf(slices: Slice[]): number {
  return Math.floor(slices.reduce((sum, s) => sum + (s.minutes * s.wage) / 60, 0));
}

export function minutesOf(slices: Slice[]): number {
  return slices.reduce((sum, s) => sum + s.minutes, 0);
}

// 時間だけで入れたときの内訳。帯は効かない
export function sliceHours(hours: number, wage: number): Slice[] {
  return [{ wage, minutes: Math.round(hours * 60) }];
}

// 入力欄の文字列から内訳と金額を出す。読めなければ null
export type ShiftInput = {
  useTimes: boolean;
  startAt: string;
  endAt: string;
  breakMin: string;
  hours: string;
  wage: string;
};

export type ShiftResult = {
  hours: number;
  breakdown: Slice[];
  dailyPay: number;
};

export function computeShift(input: ShiftInput, rates: Rate[]): ShiftResult | null {
  const wage = Math.floor(Number(input.wage));
  if (input.wage === '' || !Number.isFinite(wage) || wage < 1) return null;

  if (!input.useTimes) {
    const h = Number(input.hours);
    if (input.hours === '' || !Number.isFinite(h) || h <= 0 || h > 24) return null;
    const breakdown = sliceHours(h, wage);
    return { hours: h, breakdown, dailyPay: payOf(breakdown) };
  }

  const breakMin = input.breakMin === '' ? 0 : Math.round(Number(input.breakMin));
  if (!Number.isFinite(breakMin) || breakMin < 0) return null;

  const breakdown = sliceShift(input.startAt, input.endAt, breakMin, wage, rates);
  if (breakdown === null) return null;
  return { hours: minutesOf(breakdown) / 60, breakdown, dailyPay: payOf(breakdown) };
}

// 300 → 「5時間」, 330 → 「5時間30分」, 30 → 「30分」
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}分`;
  if (m === 0) return `${h}時間`;
  return `${h}時間${m}分`;
}
