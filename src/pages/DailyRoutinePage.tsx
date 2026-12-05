import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Copy,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  CalendarDays
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  ROUTINE_CATEGORIES,
  addDays,
  fmtDuration,
  fmtTime,
  getLocalNowMinutes,
  getLocalTodayYmd,
  prettyDate,
  recurrenceLabel,
  shortDateLabel,
  toMinutes
} from '../lib/routineSchedule';
import {
  addRoutineTask,
  deleteRoutineTaskScoped,
  duplicateRoutineTask,
  getRoutineSummaryForDate,
  resetStarterRoutine,
  saveRoutineTaskEdit,
  toggleRoutineTaskCompletion
} from '../lib/storage';
import { DailyRoutineTask } from '../lib/types';
import { RoutineTaskDialog, RoutineTaskFormValues } from '../components/routine/RoutineTaskDialog';

export const DailyRoutinePage: React.FC = () => {
  const [todayDate, setTodayDate] = useState<string>(() => getLocalTodayYmd());
  const [nowMinutes, setNowMinutes] = useState<number>(() => getLocalNowMinutes());
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalTodayYmd());
  const [, setVersion] = useState(0);

  // Modal & Delete confirmation state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<DailyRoutineTask | null>(null);
  const [defaultStart, setDefaultStart] = useState<string | undefined>(undefined);
  const [deletingTask, setDeletingTask] = useState<DailyRoutineTask | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const forceRefresh = () => setVersion(v => v + 1);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const tick = setInterval(() => {
      setTodayDate(getLocalTodayYmd());
      setNowMinutes(getLocalNowMinutes());
    }, 30000);

    const onCloudSync = () => forceRefresh();
    window.addEventListener('bankprep_data_updated', onCloudSync);

    return () => {
      clearInterval(tick);
      window.removeEventListener('bankprep_data_updated', onCloudSync);
    };
  }, []);

  const summary = getRoutineSummaryForDate(selectedDate);
  const { tasks, completions, completedCount, totalCount, percentage, totalMinutes, completedMinutes } = summary;
  const completionMap = new Map(completions.map(c => [c.taskId, c]));

  const isToday = selectedDate === todayDate;
  const isPast = selectedDate < todayDate;

  // 7-day interactive date strip centered around selectedDate (3 days before .. 3 days after)
  const stripDates = Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i - 3));

  const handleToggleTick = (task: DailyRoutineTask) => {
    const res = toggleRoutineTaskCompletion(task.id, selectedDate);
    forceRefresh();
    if (res.isCompleted && res.percentage === 100) {
      confetti({ particleCount: 70, spread: 65, origin: { y: 0.7 } });
      showToast(`100% routine completed for ${selectedDate}!`);
    }
  };

  const handleOpenAdd = (start?: string) => {
    setEditingTask(null);
    setDefaultStart(start);
    setDialogOpen(true);
  };

  const handleOpenEdit = (task: DailyRoutineTask) => {
    setEditingTask(task);
    setDefaultStart(undefined);
    setDialogOpen(true);
  };

  const handleSaveTask = (values: RoutineTaskFormValues, scope: 'one' | 'future') => {
    if (editingTask) {
      saveRoutineTaskEdit(editingTask.id, selectedDate, values, scope);
      showToast('Routine task updated');
    } else {
      addRoutineTask({
        ...values,
        startDate: selectedDate
      });
      showToast('Routine task added');
    }
    forceRefresh();
  };

  const handleDuplicate = (task: DailyRoutineTask) => {
    duplicateRoutineTask(task.id, selectedDate);
    forceRefresh();
    showToast(`Duplicated "${task.title}"`);
  };

  const handleConfirmDelete = (scope: 'one' | 'future') => {
    if (!deletingTask) return;
    deleteRoutineTaskScoped(deletingTask.id, selectedDate, scope);
    setDeletingTask(null);
    forceRefresh();
    showToast(scope === 'one' ? 'Removed for this date' : 'Routine task deleted');
  };

  const handleRestoreStarter = () => {
    resetStarterRoutine();
    forceRefresh();
    showToast('Starter banking daily routine tasks restored');
  };

  // Ring geometry (matches pixel-perfect-replay dashboard card)
  const R = 48;
  const C = 2 * Math.PI * R;
  const strokeOffset = C - (C * percentage) / 100;

  const upNextId = isToday
    ? tasks.find(t => toMinutes(t.startTime) > nowMinutes)?.id
    : undefined;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 px-4 py-3 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* Header + Date Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              isToday
                ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                : isPast
                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
            }`}>
              <CalendarDays className="w-3.5 h-3.5" />
              {isToday ? 'Today' : isPast ? 'Past Day' : 'Upcoming'}
            </span>
            <span className="text-xs text-slate-400 font-medium">{selectedDate}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {prettyDate(selectedDate)}
          </h1>
        </div>

        {/* Date Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(selectedDate, -1))}
              aria-label="Previous day"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayDate)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                isToday
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              aria-label="Next day"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <input
            type="date"
            aria-label="Pick routine date"
            value={selectedDate}
            onChange={e => e.target.value && setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />

          <button
            type="button"
            onClick={() => handleOpenAdd()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-brand-500/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            Add Routine Task
          </button>
        </div>
      </div>

      {/* 7-Day Date Strip with Date-Wise Percentage Pills */}
      <div className="grid grid-cols-7 gap-2">
        {stripDates.map(d => {
          const dayInfo = getRoutineSummaryForDate(d);
          const { dow, dayNum, month } = shortDateLabel(d);
          const isSelected = d === selectedDate;
          const isDayToday = d === todayDate;

          return (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDate(d)}
              className={`p-2.5 rounded-2xl border text-center transition-all flex flex-col items-center gap-1 ${
                isSelected
                  ? 'bg-brand-600 border-brand-600 text-white shadow-md shadow-brand-500/25'
                  : 'bg-white dark:bg-[#111827] border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-brand-400'
              }`}
            >
              <span className={`text-[10px] font-semibold uppercase ${
                isSelected ? 'text-brand-100' : isDayToday ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'
              }`}>
                {isDayToday ? 'Today' : dow}
              </span>
              <span className="text-sm sm:text-base font-extrabold leading-none">
                {dayNum}
              </span>
              <span className={`text-[9px] ${isSelected ? 'text-brand-100' : 'text-slate-400'}`}>
                {month}
              </span>
              <span className={`mt-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                isSelected
                  ? 'bg-white/20 text-white'
                  : dayInfo.totalCount === 0
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                    : dayInfo.percentage === 100
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}>
                {dayInfo.totalCount > 0 ? `${dayInfo.percentage}%` : '—'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Progress Ring & Date Summary Cards (Reference: pixel-perfect-replay Dashboard) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_2fr] gap-4">
        {/* Progress Ring Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center gap-5">
          <div className="relative shrink-0">
            <svg viewBox="0 0 120 120" className="w-28 h-28 -rotate-90">
              <circle
                cx="60"
                cy="60"
                r={R}
                fill="none"
                strokeWidth="11"
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              <circle
                cx="60"
                cy="60"
                r={R}
                fill="none"
                strokeWidth="11"
                strokeLinecap="round"
                className={`transition-all duration-500 ${
                  percentage === 100 ? 'stroke-emerald-500' : 'stroke-brand-600'
                }`}
                strokeDasharray={C}
                strokeDashoffset={strokeOffset}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                {percentage}%
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {percentage}% Completed
            </p>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">
              {totalCount === 0
                ? 'No tasks scheduled for this date.'
                : percentage === 100
                  ? 'All daily routine tasks ticked off! Great discipline.'
                  : `${totalCount - completedCount} task${totalCount - completedCount === 1 ? '' : 's'} remaining for this day.`}
            </p>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Time ticked: {fmtDuration(completedMinutes)} / {fmtDuration(totalMinutes)}
            </p>
          </div>
        </div>

        {/* 4 Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ListChecks className="w-4 h-4" />
            </span>
            <div className="mt-3">
              <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{totalCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tasks scheduled</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="mt-3">
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{completedCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Ticked done</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Circle className="w-4 h-4" />
            </span>
            <div className="mt-3">
              <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{totalCount - completedCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Remaining</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <span className="w-8 h-8 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </span>
            <div className="mt-3">
              <p className="text-2xl font-black text-brand-600 dark:text-brand-400 tabular-nums">{percentage}%</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Day progress</p>
            </div>
          </div>
        </div>
      </div>

      {/* Date-Wise Routine Timeline / Checklist */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-600" />
            Daily Routine Checklist ({completedCount}/{totalCount})
          </h2>

          <button
            type="button"
            onClick={handleRestoreStarter}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Default Banking Tasks
          </button>
        </div>

        {tasks.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center space-y-3 shadow-sm">
            <p className="text-base font-bold text-slate-900 dark:text-white">
              No routine tasks scheduled for {selectedDate}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Add daily recurring tasks so they appear automatically every day, or restore the default banking aspirant routine.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleOpenAdd()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Add Routine Task
              </button>
              <button
                type="button"
                onClick={handleRestoreStarter}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Load Starter Routine
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-0">
            {tasks.map((task, idx) => {
              const prev = tasks[idx - 1];
              const gap = prev ? toMinutes(task.startTime) - toMinutes(prev.endTime) : 0;

              const doneRecord = completionMap.get(task.id);
              const isDone = Boolean(doneRecord);
              const startMins = toMinutes(task.startTime);
              const endMins = toMinutes(task.endTime);
              const duration = Math.max(0, endMins - startMins);
              const isCurrent = isToday && nowMinutes >= startMins && nowMinutes < endMins;
              const isUpNext = upNextId === task.id;
              const currentPct = isCurrent && duration > 0
                ? Math.min(100, Math.round(((nowMinutes - startMins) / duration) * 100))
                : 0;

              const catMeta = ROUTINE_CATEGORIES.find(c => c.value === task.category);

              return (
                <React.Fragment key={task.id}>
                  {/* Free Time Gap Row */}
                  {prev && gap >= 15 && (
                    <div className="flex items-center gap-3 mb-2.5">
                      <div className="w-16 shrink-0" />
                      <button
                        type="button"
                        onClick={() => handleOpenAdd(prev.endTime.slice(0, 5))}
                        className="group flex-1 flex items-center gap-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-3 py-1.5 text-[11px] text-slate-400 hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>{fmtDuration(gap)} free window</span>
                        <span className="ml-auto opacity-0 group-hover:opacity-100 font-semibold transition-opacity">
                          + Add task here
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Timeline Task Row */}
                  <div className="flex gap-3">
                    {/* Start Time Column */}
                    <div className="w-16 shrink-0 pt-3.5 text-right text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                      {fmtTime(task.startTime)}
                    </div>

                    {/* Interactive Tick Rail */}
                    <div className="flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => handleToggleTick(task)}
                        aria-label={isDone ? `Uncheck ${task.title}` : `Tick ${task.title} as completed`}
                        title={isDone ? 'Click to mark incomplete' : 'Click to tick completed'}
                        className={`relative z-10 mt-1.5 w-10 h-10 rounded-2xl border-2 flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0 ${
                          isDone
                            ? 'border-transparent text-white shadow-sm'
                            : 'bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                        style={
                          isDone
                            ? { backgroundColor: task.color }
                            : { borderColor: task.color }
                        }
                      >
                        {isDone ? (
                          <Check className="w-5 h-5" strokeWidth={3} />
                        ) : (
                          <span
                            className="w-2.5 h-2.5 rounded-full opacity-35"
                            style={{ backgroundColor: task.color }}
                          />
                        )}
                      </button>
                      <div
                        className="w-0.5 flex-1 min-h-[14px] rounded-full my-1"
                        style={{ backgroundColor: task.color, opacity: 0.25 }}
                      />
                    </div>

                    {/* Task Card */}
                    <div
                      className={`mb-3 flex-1 min-w-0 rounded-2xl border p-4 transition-all ${
                        isCurrent
                          ? 'bg-white dark:bg-[#111827] border-brand-500 ring-2 ring-brand-500/20 shadow-md'
                          : 'bg-white dark:bg-[#111827] border-slate-200/80 dark:border-slate-800 shadow-sm'
                      } ${isDone ? 'opacity-75' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleTick(task)}
                              className={`text-left text-sm font-bold transition-colors ${
                                isDone
                                  ? 'line-through decoration-2 text-slate-500 dark:text-slate-400'
                                  : 'text-slate-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400'
                              }`}
                            >
                              {task.title}
                            </button>

                            {catMeta && (
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${catMeta.badgeClass}`}>
                                {catMeta.label}
                              </span>
                            )}

                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded-full bg-brand-600 text-white text-[10px] font-bold uppercase tracking-wider">
                                Now
                              </span>
                            )}
                            {isUpNext && !isCurrent && (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold uppercase tracking-wider">
                                Up next
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {fmtTime(task.startTime)} – {fmtTime(task.endTime)} · {fmtDuration(duration)} ·{' '}
                            <span>{recurrenceLabel(task.recurrenceType, task.recurrenceDays)}</span>
                          </p>

                          {task.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                              {task.description}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {isDone && doneRecord ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                                <Check className="w-3 h-3" />
                                Completed at{' '}
                                {new Date(doneRecord.completedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            ) : isPast ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                                Missed
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Task Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(task)}
                            title="Edit routine task"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(task)}
                            title="Duplicate for this date"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTask(task)}
                            title="Delete task"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Live progress bar inside current slot */}
                      {isCurrent && (
                        <div className="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-brand-600 transition-all"
                            style={{ width: `${currentPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}

            {/* Add Another Activity Bottom Row */}
            <div className="flex gap-3 pt-1">
              <div className="w-16 shrink-0" />
              <button
                type="button"
                onClick={() => handleOpenAdd(tasks[tasks.length - 1]?.endTime.slice(0, 5))}
                className="flex-1 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Another Routine Task
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Task Modal */}
      <RoutineTaskDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        date={selectedDate}
        dayTasks={tasks}
        editingTask={editingTask}
        defaultStart={defaultStart}
        onSave={handleSaveTask}
      />

      {/* Delete Scope Modal */}
      {deletingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Delete &ldquo;{deletingTask.title}&rdquo;?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {deletingTask.recurrenceType !== 'none'
                ? 'This is a repeating daily routine task. Past completion history before this date is preserved.'
                : 'This task will be removed from this date.'}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingTask(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              {deletingTask.recurrenceType !== 'none' && (
                <button
                  type="button"
                  onClick={() => handleConfirmDelete('one')}
                  className="px-4 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-xs font-bold hover:bg-amber-200"
                >
                  Only on {selectedDate}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleConfirmDelete('future')}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm"
              >
                {deletingTask.recurrenceType !== 'none' ? 'This & future dates' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
