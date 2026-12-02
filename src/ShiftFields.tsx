import type { ShiftInput } from './lib/pay';

type Props = {
  value: ShiftInput;
  onChange: (next: ShiftInput) => void;
};

// 記録の追加と編集で同じものを使う
export default function ShiftFields({ value, onChange }: Props) {
  const set = (patch: Partial<ShiftInput>) => onChange({ ...value, ...patch });

  return (
    <>
      <div className="toggle input-mode" role="group" aria-label="入力のしかた">
        <button
          type="button"
          aria-pressed={value.useTimes}
          onClick={() => set({ useTimes: true })}
        >
          時刻で入れる
        </button>
        <button
          type="button"
          aria-pressed={!value.useTimes}
          onClick={() => set({ useTimes: false })}
        >
          時間で入れる
        </button>
      </div>

      {value.useTimes ? (
        <div className="row times">
          <label>
            開始
            <input
              type="time"
              value={value.startAt}
              onChange={(e) => set({ startAt: e.target.value })}
            />
          </label>
          <label>
            終了
            <input
              type="time"
              value={value.endAt}
              onChange={(e) => set({ endAt: e.target.value })}
            />
          </label>
          <label>
            休憩（分）
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={5}
              placeholder="0"
              value={value.breakMin}
              onChange={(e) => set({ breakMin: e.target.value })}
            />
          </label>
        </div>
      ) : (
        <div className="row">
          <label>
            時間（h）
            <input
              type="number"
              step="0.25"
              min="0.25"
              max="24"
              value={value.hours}
              onChange={(e) => set({ hours: e.target.value })}
            />
          </label>
          <label>
            基本時給（円）
            <input
              type="number"
              step="1"
              min="1"
              value={value.wage}
              onChange={(e) => set({ wage: e.target.value })}
            />
          </label>
        </div>
      )}

      {value.useTimes && (
        <div className="row">
          <label>
            基本時給（円）
            <input
              type="number"
              step="1"
              min="1"
              value={value.wage}
              onChange={(e) => set({ wage: e.target.value })}
            />
          </label>
        </div>
      )}
    </>
  );
}
