import { formatMinutes, type ShiftInput, type ShiftResult } from './lib/pay';

type Props = {
  input: ShiftInput;
  result: ShiftResult | null;
  payday: string | null;
};

const yen = (value: number) => `¥${value.toLocaleString('ja-JP')}`;

// 追加する前に, 実働と金額と支給日を見せる
export default function ShiftSummary({ input, result, payday }: Props) {
  if (result === null) {
    // 入力の途中では何も言わない。埋まっているのに出せないときだけ知らせる
    const filled = input.wage !== '' && (input.useTimes
      ? input.startAt !== '' && input.endAt !== ''
      : input.hours !== '');
    if (!filled) return null;
    return (
      <p className="note form-note">
        この入力では計算できません。休憩が勤務時間より長くないか, 開始と終了が同じになっていないか確かめてください。
      </p>
    );
  }

  const minutes = Math.round(result.hours * 60);
  const slash = payday === null ? null : payday.replace(/-/g, '/');

  return (
    <p className="note form-note">
      実働 {formatMinutes(minutes)} → <strong>{yen(result.dailyPay)}</strong>
      {slash !== null && <>・{slash} に支給される分です</>}
      {result.breakdown.length > 1 && (
        <span className="slices">
          {result.breakdown.map((s) => (
            <span key={s.wage}>
              {s.wage.toLocaleString('ja-JP')}円 × {formatMinutes(s.minutes)}
            </span>
          ))}
        </span>
      )}
    </p>
  );
}
