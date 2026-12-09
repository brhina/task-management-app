import { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Plus,
  ShieldAlert,
  ArrowRight,
  CalendarPlus,
} from 'lucide-react';
import PageShell from '../../components/common/PageShell';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import CreateTask from '../tasks/CreateTask';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import { getPriorityColor, getStatusColor, TASK_STATUS } from '../../constants/taskStatus';
import type { Task, Project } from '../../types';

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function toDayKey(d: Date): string {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

export default function FocusSchedule() {
  const { isAdmin } = useContext(UserContext);
  const canViewAll = isAdmin;
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [defaultDueDate, setDefaultDueDate] = useState('');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = { limit: '100', topLevel: 'true' };
      if (scope === 'mine' || !canViewAll) {
        params.assignedTo = 'me';
      }
      const [tasksRes, projectsRes] = await Promise.all([
        api.get(apiPaths.TASKS.GET_ALL_TASKS, { params }),
        api.get(apiPaths.PROJECTS.LIST).catch(() => ({ data: { data: { projects: [] } } })),
      ]);
      setTasks(tasksRes.data?.data?.tasks || []);
      setProjects(projectsRes.data?.data?.projects || []);
    } catch (err) {
      console.error('Failed to load focus schedule:', err);
    } finally {
      setLoading(false);
    }
  }, [scope, canViewAll]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p._id, p.name])),
    [projects],
  );

  const getProjectName = (task: Task): string => {
    if (!task.projectId) return 'General';
    if (typeof task.projectId === 'object') return task.projectId.name || 'Project';
    return projectMap.get(task.projectId) || 'Project';
  };

  const todayStart = useMemo(() => startOfDay(new Date()), []);
  const todayKey = useMemo(() => toDayKey(todayStart), [todayStart]);

  const upcomingDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(todayStart);
      date.setDate(todayStart.getDate() + i);
      return {
        date,
        key: toDayKey(date),
        label:
          i === 0
            ? 'Today'
            : i === 1
            ? 'Tomorrow'
            : date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      };
    });
  }, [todayStart]);

  const openTasks = useMemo(
    () => tasks.filter((t) => t.status !== TASK_STATUS.COMPLETED),
    [tasks],
  );

  const overdueTasks = useMemo(
    () =>
      openTasks
        .filter((t) => t.dueDate && new Date(t.dueDate) < todayStart)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
    [openTasks, todayStart],
  );

  const criticalOrHighFocus = useMemo(
    () =>
      openTasks
        .filter(
          (t) =>
            (t.priority === 'Critical' || t.priority === 'High' || t.status === TASK_STATUS.IN_PROGRESS) &&
            (!t.dueDate || toDayKey(new Date(t.dueDate)) >= todayKey),
        )
        .slice(0, 8),
    [openTasks, todayKey],
  );

  const blockedTasks = useMemo(
    () => openTasks.filter((t) => t.blockersText && t.blockersText.length > 0),
    [openTasks],
  );

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const day of upcomingDays) map.set(day.key, []);
    for (const t of openTasks) {
      if (!t.dueDate) continue;
      const key = toDayKey(new Date(t.dueDate));
      const bucket = map.get(key);
      if (bucket) bucket.push(t);
    }
    return map;
  }, [openTasks, upcomingDays]);

  const handleMarkDone = async (taskId: string) => {
    setUpdatingId(taskId);
    try {
      await api.put(apiPaths.TASKS.UPDATE_TASK_STATUS.replace(':id', taskId), {
        status: TASK_STATUS.COMPLETED,
      });
      await fetchData();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleReschedule = async (taskId: string, daysOffset: number) => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    target.setHours(18, 0, 0, 0);
    setUpdatingId(taskId);
    try {
      await api.put(apiPaths.TASKS.UPDATE_TASK.replace(':id', taskId), {
        dueDate: target.toISOString(),
      });
      await fetchData();
    } finally {
      setUpdatingId(null);
    }
  };

  const openQuickAddForDay = (dayDate: Date) => {
    const target = new Date(dayDate);
    target.setHours(18, 0, 0, 0);
    setDefaultDueDate(target.toISOString().slice(0, 16));
    setCreateOpen(true);
  };

  return (
    <PageShell
      title="My Focus & Schedule"
      actions={
        <>
          {canViewAll && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  scope === 'mine' ? 'bg-white text-primary shadow-sm' : 'text-slate-600'
                }`}
              >
                Assigned to Me
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  scope === 'all' ? 'bg-white text-primary shadow-sm' : 'text-slate-600'
                }`}
              >
                All Workspace
              </button>
            </div>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => openQuickAddForDay(new Date())}
              className="btn-primary text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Quick Capture
            </button>
          )}
        </>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <LoadingSpinner size="lg" message="Building your schedule..." />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Left: Overdue Triage + Focus Queue + Blockers */}
            <div className="xl:col-span-5 space-y-5">
              {/* Overdue */}
              <div className="card space-y-3 border-rose-200/70">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    Overdue Triage ({overdueTasks.length})
                  </h3>
                </div>
                {overdueTasks.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-500">
                    Zero overdue items. You are ahead of schedule.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {overdueTasks.map((t) => (
                      <div
                        key={t._id}
                        className="p-3 rounded-xl border border-rose-200/80 bg-rose-50/40 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/tasks/${t._id}`}
                            className="text-xs font-bold text-slate-800 hover:text-primary line-clamp-1"
                          >
                            {t.title}
                          </Link>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${getPriorityColor(
                              t.priority,
                            )}`}
                          >
                            {t.priority}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            {getProjectName(t)} • Due {new Date(t.dueDate).toLocaleDateString()}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={updatingId === t._id}
                              onClick={() => handleReschedule(t._id, 0)}
                              className="px-2 py-0.5 rounded bg-white border border-slate-200 hover:border-primary/40 hover:text-primary text-slate-700 font-semibold transition-colors"
                            >
                              Today
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === t._id}
                              onClick={() => handleReschedule(t._id, 3)}
                              className="px-2 py-0.5 rounded bg-white border border-slate-200 hover:border-primary/40 hover:text-primary text-slate-700 font-semibold transition-colors"
                            >
                              +3d
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === t._id}
                              onClick={() => handleMarkDone(t._id)}
                              className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Priority Focus Queue */}
              <div className="card space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-500" />
                    Active Priority Focus
                  </h3>
                  <Link to="/tasks" className="text-xs text-primary font-semibold hover:underline">
                    All Tasks
                  </Link>
                </div>
                {criticalOrHighFocus.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No active high-priority focus items.</p>
                ) : (
                  <div className="space-y-2">
                    {criticalOrHighFocus.map((t) => (
                      <div
                        key={t._id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 hover:border-primary/35 bg-white transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/tasks/${t._id}`}
                            className="text-xs font-bold text-slate-800 hover:text-primary truncate block"
                          >
                            {t.title}
                          </Link>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>{getProjectName(t)}</span>
                            <span>•</span>
                            <span className={getStatusColor(t.status).split(' ')[1] || 'text-slate-600'}>
                              {t.status}
                            </span>
                            {t.effortHours ? <span>• {t.effortHours}h</span> : null}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${getPriorityColor(
                              t.priority,
                            )}`}
                          >
                            {t.priority}
                          </span>
                          <button
                            type="button"
                            disabled={updatingId === t._id}
                            onClick={() => handleMarkDone(t._id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                            title="Mark Completed"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Blockers Watch */}
              {blockedTasks.length > 0 && (
                <div className="card space-y-2.5 border-amber-200/80">
                  <h3 className="text-sm font-bold text-amber-800 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" />
                    Blocked Items ({blockedTasks.length})
                  </h3>
                  {blockedTasks.map((t) => (
                    <Link
                      key={t._id}
                      to={`/tasks/${t._id}`}
                      className="block p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/70 hover:bg-amber-50 transition-colors"
                    >
                      <div className="text-xs font-bold text-slate-800">{t.title}</div>
                      <div className="text-[11px] text-amber-800 mt-0.5">
                        {t.blockersText?.join(' • ')}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Right: 7-Day Execution Timeline */}
            <div className="xl:col-span-7 card space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-800">7-Day Execution Schedule</h3>
              </div>

              <div className="space-y-3">
                {upcomingDays.map(({ date, key, label }) => {
                  const dayTasks = tasksByDay.get(key) || [];
                  const dayHours = dayTasks.reduce((sum, t) => sum + (t.effortHours || 1), 0);
                  const isToday = key === todayKey;
                  return (
                    <div
                      key={key}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        isToday
                          ? 'border-primary/35 bg-primary-light/30'
                          : 'border-slate-200/80 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-extrabold ${
                              isToday ? 'text-primary-hover' : 'text-slate-800'
                            }`}
                          >
                            {label}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-600 tabular-nums">
                            {dayTasks.length} tasks • ~{dayHours}h
                          </span>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => openQuickAddForDay(date)}
                            className="text-[11px] font-semibold text-primary hover:text-primary-hover flex items-center gap-1"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" /> Add
                          </button>
                        )}
                      </div>

                      {dayTasks.length === 0 ? (
                        <div className="text-[11px] text-slate-400 italic">No tasks due</div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {dayTasks.map((t) => (
                            <Link
                              key={t._id}
                              to={`/tasks/${t._id}`}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-slate-200 hover:border-primary/40 transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-800 truncate">
                                  {t.title}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {getProjectName(t)} • {t.status}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full border ${getPriorityColor(
                                    t.priority,
                                  )}`}
                                >
                                  {t.priority}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <CreateTask
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultDueDate={defaultDueDate}
        onCreated={fetchData}
      />
    </PageShell>
  );
}
