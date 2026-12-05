import React, { useEffect, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import {
  DAY_SHORT,
  ROUTINE_CATEGORIES,
  ROUTINE_COLORS,
  dayOfWeek,
  findOverlaps,
  fmtTime,
  toMinutes
} from '../../lib/routineSchedule';
import {
  DailyRoutineTask,
  RoutineCategory,
  RoutineRecurrenceType
} from '../../lib/types';

export interface RoutineTaskFormValues {
  title: string;
  description?: string;
  category: RoutineCategory;
  color: string;
  startTime: string;
  endTime: string;
  recurrenceType: RoutineRecurrenceType;
  recurrenceDays: number[];
}

interface RoutineTaskDialogProps {
  open: boolean;
  onClose: () => void;
  date: string;
  dayTasks: DailyRoutineTask[];
  editingTask?: DailyRoutineTask | null;
  defaultStart?: string;
  onSave: (values: RoutineTaskFormValues, scope: 'one' | 'future') => void;
}

export const RoutineTaskDialog: React.FC<RoutineTaskDialogProps> = ({
  open,
  onClose,
  date,
  dayTasks,
  editingTask,
  defaultStart,
  onSave
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RoutineCategory>('quant');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [color, setColor] = useState<string>(ROUTINE_COLORS[0]);
  const [recurrenceType, setRecurrenceType] = useState<RoutineRecurrenceType>('daily');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);
  const [scope, setScope] = useState<'one' | 'future'>('future');
  const [error, setError] = useState<string | null>(null);
  const [conflictAck, setConflictAck] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConflictAck(false);

    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description || '');
      setCategory(editingTask.category);
      setStartTime(editingTask.startTime.slice(0, 5));
      setEndTime(editingTask.endTime.slice(0, 5));
      setColor(editingTask.color);
      setRecurrenceType(editingTask.recurrenceType);
      setRecurrenceDays(editingTask.recurrenceDays || []);
      setScope('future');
    } else {
      const s = defaultStart || '09:00';
      const endMins = Math.min(toMinutes(s) + 60, 23 * 60 + 59);
      const e = `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`;
      setTitle('');
      setDescription('');
      setCategory('quant');
      setStartTime(s);
      setEndTime(e);
      setColor(ROUTINE_COLORS[0]);
      setRecurrenceType('daily');
      setRecurrenceDays([dayOfWeek(date)]);
      setScope('future');
    }
  }, [open, editingTask, defaultStart, date]);

  if (!open) return null;

  const isRecurringEdit = Boolean(editingTask && editingTask.recurrenceType !== 'none');
  const overlaps = startTime < endTime ? findOverlaps(dayTasks, startTime, endTime, editingTask?.id) : [];

  const toggleCustomDay = (dayIndex: number) => {
    setRecurrenceDays(prev =>
      prev.includes(dayIndex) ? prev.filter(d => d !== dayIndex) : [...prev, dayIndex].sort()
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please enter a task title.');
      return;
    }
    if (startTime >= endTime) {
      setError('End time must be after start time.');
      return;
    }
    if (recurrenceType === 'custom' && recurrenceDays.length === 0) {
      setError('Please select at least one day of the week.');
      return;
    }
    if (overlaps.length > 0 && !conflictAck) {
      setConflictAck(true);
      return;
    }

    onSave(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        color,
        startTime,
        endTime,
        recurrenceType,
        recurrenceDays: recurrenceType === 'custom' ? recurrenceDays : []
      },
      scope
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            {editingTask ? 'Edit Routine Task' : 'New Daily Routine Task'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Task Title
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={120}
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Solve 5 Prelims Puzzles + 20 Arithmetic Qs"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Start Time
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={e => {
                  setStartTime(e.target.value);
                  setConflictAck(false);
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                End Time
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={e => {
                  setEndTime(e.target.value);
                  setConflictAck(false);
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Subject / Category
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value as RoutineCategory)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {ROUTINE_CATEGORIES.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Repeat Schedule
              </label>
              <select
                value={recurrenceType}
                onChange={e => setRecurrenceType(e.target.value as RoutineRecurrenceType)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="daily">Every day (Daily Routine)</option>
                <option value="weekdays">Weekdays (Mon–Fri)</option>
                <option value="weekends">Weekends (Sat–Sun)</option>
                <option value="custom">Custom days</option>
                <option value="none">Only this date ({date})</option>
              </select>
            </div>
          </div>

          {recurrenceType === 'custom' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Days
              </label>
              <div className="flex gap-1.5">
                {DAY_SHORT.map((day, idx) => {
                  const selected = recurrenceDays.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleCustomDay(idx)}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${
                        selected
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {day.slice(0, 2)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Color Tag
            </label>
            <div className="flex flex-wrap gap-2">
              {ROUTINE_COLORS.map(c => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === c
                      ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#111827] scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notes / Target Details (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="e.g. Complete 1 sectional test & analyze wrong answers"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {isRecurringEdit && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Apply changes to:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['one', 'future'] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                      scope === s
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {s === 'one' ? 'Only this date' : 'This & future dates'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {overlaps.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Time overlaps with {overlaps.map(o => `${o.title} (${fmtTime(o.startTime)})`).join(', ')}
                </p>
                {conflictAck && (
                  <p className="text-[11px] mt-0.5 opacity-90">
                    Click &ldquo;Save Anyway&rdquo; to keep both in this time slot.
                  </p>
                )}
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-md shadow-brand-500/20"
            >
              {conflictAck && overlaps.length > 0
                ? 'Save Anyway'
                : editingTask
                  ? 'Save Changes'
                  : 'Add Routine Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
