import { useState, useEffect, useCallback, type FormEvent } from 'react';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import type { TimeEntry } from '../../types';
import { Timer, Square, Play, Plus } from 'lucide-react';

interface Props {
  taskId: string;
  canEdit?: boolean;
}

export default function TaskTimeTracking({ taskId, canEdit = true }: Props) {
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [running, setRunning] = useState<TimeEntry | null>(null);
  const [manualHours, setManualHours] = useState('1');
  const [description, setDescription] = useState('');
  const [billable, setBillable] = useState(true);
  const [reportHours, setReportHours] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const [listRes, reportRes] = await Promise.all([
        api.get(apiPaths.TIME_ENTRIES.LIST, { params: { taskId } }),
        api.get(apiPaths.TIME_ENTRIES.REPORT, { params: { taskId } }),
      ]);
      const list: TimeEntry[] = listRes.data.data || [];
      setEntries(list.filter((e) => !e.running));
      setRunning(list.find((e) => e.running) || null);
      setReportHours(reportRes.data.data?.totalHours || 0);
    } catch (err) {
      console.error(err);
    }
  }, [taskId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const start = async () => {
    await api.post(apiPaths.TASKS.TIMER_START.replace(':id', taskId), { billable });
    await refresh();
  };

  const stop = async () => {
    await api.post(apiPaths.TASKS.TIMER_STOP.replace(':id', taskId));
    await refresh();
  };

  const addManual = async (e: FormEvent) => {
    e.preventDefault();
    const hours = parseFloat(manualHours);
    if (!hours || hours <= 0) return;
    const end = new Date();
    const startTime = new Date(end.getTime() - hours * 3600000);
    await api.post(apiPaths.TIME_ENTRIES.CREATE, {
      taskId,
      startTime: startTime.toISOString(),
      endTime: end.toISOString(),
      description,
      billable,
    });
    setDescription('');
    await refresh();
  };

  const formatDuration = (start: string, end?: string) => {
    if (!end) return '…';
    const h = (new Date(end).getTime() - new Date(start).getTime()) / 3600000;
    return `${h.toFixed(2)}h`;
  };

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
          <Timer className="w-4 h-4 text-primary" /> Time Tracking
        </h3>
        <span className="text-xs font-semibold text-slate-600 tabular-nums">
          Total logged: <strong className="text-slate-800">{reportHours.toFixed(2)}h</strong>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50 transition-colors"
            disabled={!canEdit}
          >
            <Square className="w-3.5 h-3.5" /> Stop Timer
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50 transition-colors"
            disabled={!canEdit}
          >
            <Play className="w-3.5 h-3.5" /> Start Timer
          </button>
        )}
        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={billable}
            onChange={(e) => setBillable(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-primary focus:ring-primary/30"
          />
          Billable
        </label>
      </div>

      <form onSubmit={addManual} className="flex flex-wrap gap-2">
        <input
          type="number"
          min="0.25"
          step="0.25"
          value={manualHours}
          onChange={(e) => setManualHours(e.target.value)}
          className="input-field w-20 text-xs py-1.5"
          aria-label="Hours"
        />
        <input
          type="text"
          placeholder="Work log note..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="input-field flex-1 min-w-[140px] text-xs py-1.5"
        />
        <button
          type="submit"
          className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-50"
          disabled={!canEdit}
        >
          <Plus className="w-3.5 h-3.5" /> Log Time
        </button>
      </form>

      {entries.length > 0 && (
        <ul className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-100 text-xs">
          {entries.slice(0, 10).map((e) => (
            <li
              key={e._id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100"
            >
              <span className="text-slate-700 truncate">{e.description || 'Time entry'}</span>
              <span className="font-semibold text-slate-600 tabular-nums shrink-0">
                {formatDuration(e.startTime, e.endTime)}
                {e.billable ? '' : ' (nb)'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
