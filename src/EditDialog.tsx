import { useEffect, useRef, useState } from 'react';
import ShiftFields from './ShiftFields';
import ShiftSummary from './ShiftSummary';
import WorkplacePicker from './WorkplacePicker';
import { paydayFor } from './lib/period';
import { computeShift, type ShiftInput } from './lib/pay';
import type { ShiftRecord, Workplace } from './lib/storage';

type Props = {
  record: ShiftRecord;
  workplaces: Workplace[];
  onSave: (record: ShiftRecord) => void;
  onDelete: (record: ShiftRecord) => void;
  onClose: () => void;
};

// 呼ぶ側が record ごとに key を変えるので, 初期値はここで入れるだけでよい
export default function EditDialog({
  record,
  workplaces,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [workplaceId, setWorkplaceId] = useState(record.workplaceId);
  const [date, setDate] = useState(record.date);
  const [input, setInput] = useState<ShiftInput>({
    useTimes: record.startAt !== null && record.endAt !== null,
    startAt: record.startAt ?? '18:00',
    endAt: record.endAt ?? '23:00',
    breakMin: record.breakMin > 0 ? String(record.breakMin) : '',
    hours: String(record.hours),
    wage: String(record.wage),
  });
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const place = workplaces.find((w) => w.id === workplaceId) ?? workplaces[0];
  const result = computeShift(input, place.rates);
  const pay = date === '' ? null : paydayFor(date, place.payday, place.closingDay);

  const handleSave = () => {
    if (date === '' || result === null) {
      setError('日付と時間をもう一度確かめてください。休憩は勤務時間より短くしてください。');
      return;
    }
    onSave({
      ...record,
      workplaceId,
      date,
      startAt: input.useTimes ? input.startAt : null,
      endAt: input.useTimes ? input.endAt : null,
      breakMin: input.useTimes && input.breakMin !== '' ? Math.round(Number(input.breakMin)) : 0,
      hours: result.hours,
      wage: Math.floor(Number(input.wage)),
      breakdown: result.breakdown,
      dailyPay: result.dailyPay,
    });
  };

  return (
    <dialog className="edit" ref={dialog} aria-labelledby="edit-title" onClose={onClose}>
      <h2 id="edit-title">記録を直す</h2>

      <WorkplacePicker workplaces={workplaces} value={workplaceId} onChange={setWorkplaceId} />

      <label>
        日付
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>

      <ShiftFields value={input} onChange={setInput} />
      <ShiftSummary input={input} result={result} payday={pay} />

      {error !== '' && <p className="error" role="alert">{error}</p>}

      <div className="edit-actions">
        <button type="button" className="primary-btn" onClick={handleSave}>
          保存する
        </button>
        <button type="button" className="link-btn" onClick={onClose}>
          やめる
        </button>
        <button type="button" className="danger-btn" onClick={() => onDelete(record)}>
          削除
        </button>
      </div>
    </dialog>
  );
}
