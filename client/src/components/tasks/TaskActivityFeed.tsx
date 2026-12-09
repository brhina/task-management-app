import { useState, useEffect, useCallback } from 'react';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import type { TaskActivityItem } from '../../types';
import { History } from 'lucide-react';

interface Props {
  taskId: string;
}

export default function TaskActivityFeed({ taskId }: Props) {
  const [items, setItems] = useState<TaskActivityItem[]>([]);
  const [open, setOpen] = useState(true);

  const fetchActivity = useCallback(async () => {
    try {
      const res = await api.get(apiPaths.TASKS.ACTIVITY.replace(':id', taskId));
      setItems(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  }, [taskId]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  const actorName = (a: TaskActivityItem) =>
    typeof a.actorId === 'object' ? a.actorId.name : 'Someone';

  const label = (a: TaskActivityItem) => {
    if (a.field) return `${a.action}: ${a.field} ${a.from ?? ''} → ${a.to ?? ''}`;
    return a.action.replace(/_/g, ' ');
  };

  return (
    <div className="card space-y-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-600"
      >
        <span className="flex items-center gap-2">
          <History className="w-4 h-4 text-primary" /> Activity Timeline
        </span>
        <span className="text-xs font-semibold normal-case text-primary hover:text-primary-hover">
          {open ? 'Hide' : 'Show'}
        </span>
      </button>
      {open && (
        <ul className="space-y-2.5 max-h-64 overflow-y-auto pt-1">
          {items.length === 0 && (
            <li className="text-xs text-slate-400 italic">No activity recorded yet.</li>
          )}
          {items.map((a) => (
            <li key={a._id} className="text-xs text-slate-600 border-l-2 border-primary/30 pl-3 py-0.5">
              <span className="font-semibold text-slate-800">{actorName(a)}</span> {label(a)}
              <div className="text-[11px] text-slate-400 mt-0.5">
                {new Date(a.createdAt).toLocaleString()}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
