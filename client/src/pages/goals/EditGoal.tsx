import { useState, useEffect, useContext, type FormEvent } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import PageShell from '../../components/common/PageShell';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import GoalFormFields from '../../components/goals/GoalFormFields';
import type { GoalTimeframe, Project } from '../../types';

interface GoalResponse {
  goal: {
    _id: string;
    title: string;
    objective?: string;
    metric?: string;
    targetValue?: number;
    currentValue?: number;
    timeframe: GoalTimeframe;
    status: 'Not Started' | 'In Progress' | 'On Track' | 'At Risk' | 'Behind' | 'Completed' | 'Closed';
    category: 'Company' | 'Team' | 'Individual';
    priority: 'Low' | 'Medium' | 'High' | 'Critical';
  };
  linkedProjects: Project[];
  linkedTasks: { _id: string; title: string }[];
}

function EditGoal() {
  const { user, isAdmin } = useContext(UserContext);
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [metric, setMetric] = useState('');
  const [targetValue, setTargetValue] = useState<number | ''>('');
  const [currentValue, setCurrentValue] = useState<number | ''>('');
  const [timeframe, setTimeframe] = useState<GoalTimeframe>('Quarterly');
  const [category, setCategory] = useState<'Company' | 'Team' | 'Individual'>('Company');
  const [status, setStatus] = useState<string>('On Track');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('Medium');
  const [saving, setSaving] = useState(false);
  const [linkedProjects, setLinkedProjects] = useState<Project[]>([]);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [showLinkDropdown, setShowLinkDropdown] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      api.get(apiPaths.GOALS.GET_BY_ID.replace(':id', id)).then((r) => {
        const data: GoalResponse = r.data.data || r.data;
        const goal = data.goal || data;
        setTitle(goal.title || '');
        setObjective(goal.objective || '');
        setMetric(goal.metric || '');
        setTargetValue(goal.targetValue ?? '');
        setCurrentValue(goal.currentValue ?? '');
        setTimeframe(goal.timeframe || 'Quarterly');
        setCategory(goal.category || 'Company');
        setStatus(goal.status || 'On Track');
        setPriority(goal.priority || 'Medium');
        setLinkedProjects(data.linkedProjects || []);
      }),
      api.get(apiPaths.PROJECTS.LIST).then((r) => setAllProjects(r.data?.data?.projects || [])),
    ])
      .catch((err: unknown) => {
        setError(getApiErrorMessage(err, 'Failed to load goal'));
      })
      .finally(() => setLoading(false));
  }, [id]);

  const availableProjects = allProjects.filter(
    (p) => !linkedProjects.some((lp) => lp._id === p._id)
  );

  const goalProgress =
    targetValue !== '' && currentValue !== '' && Number(targetValue) > 0
      ? Math.min(100, Math.round((Number(currentValue) / Number(targetValue)) * 100))
      : 0;

  const handleLinkProject = async (projectId: string) => {
    try {
      await api.post(apiPaths.GOALS.LINK_PROJECT.replace(':id', id || ''), { projectId });
      const project = allProjects.find((p) => p._id === projectId);
      if (project) setLinkedProjects((prev) => [...prev, project]);
      setShowLinkDropdown(false);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to link project'));
    }
  };

  const handleUnlinkProject = async (projectId: string) => {
    try {
      await api.post(apiPaths.GOALS.UNLINK_PROJECT.replace(':id', id || ''), { projectId });
      setLinkedProjects((prev) => prev.filter((p) => p._id !== projectId));
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to unlink project'));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Goal title is required');

    try {
      setSaving(true);
      setError('');
      await api.put(apiPaths.GOALS.UPDATE.replace(':id', id || ''), {
        title: title.trim(),
        objective: objective.trim(),
        metric: metric.trim(),
        timeframe,
        category,
        status,
        priority,
        targetValue: targetValue === '' ? undefined : Number(targetValue),
        currentValue: currentValue === '' ? undefined : Number(currentValue),
      });
      navigate(`/goals/${id}`);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to update goal'));
    } finally {
      setSaving(false);
    }
  };
  if (!user || !isAdmin) {
    return <PageShell title="Access Denied" subtitle="Admin only." />;
  }

  if (loading) {
    return (
      <PageShell title="Edit Goal" subtitle="Loading goal...">
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" text="Loading goal data..." />
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Edit Goal"
      actions={
        <Link to={`/goals/${id}`} className="btn-secondary text-xs">
          Back to Goal
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="max-w-7xl space-y-4">
        {error && <div className="alert-error">{error}</div>}
        <GoalFormFields
          title={title}
          onTitleChange={setTitle}
          objective={objective}
          onObjectiveChange={setObjective}
          category={category}
          onCategoryChange={setCategory}
          status={status}
          onStatusChange={setStatus}
          priority={priority}
          onPriorityChange={setPriority}
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
          metric={metric}
          onMetricChange={setMetric}
          targetValue={targetValue}
          onTargetValueChange={setTargetValue}
          includeCompletedStatuses
          extraMeasurementSlot={
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              <div className="sm:col-span-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                  Current Value
                </div>
                <input
                  type="number"
                  min={0}
                  value={currentValue}
                  onChange={(e) =>
                    setCurrentValue(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="input-field w-full text-sm"
                  placeholder="Current progress value"
                />
              </div>
              <div className="flex items-end">
                {targetValue !== '' && currentValue !== '' && (
                  <div className="w-full p-3 rounded-lg bg-slate-50 border border-gray-200/70">
                    <div className="text-xs text-slate-500 mb-1">Progress</div>
                    <div className="h-2 rounded-full bg-gray-200 overflow-hidden mb-1">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${goalProgress}%` }}
                      />
                    </div>
                    <div className="text-xs font-bold text-slate-700">{goalProgress}%</div>
                  </div>
                )}
              </div>
            </div>
          }
        />

        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Linked Projects
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowLinkDropdown(!showLinkDropdown)}
                className="text-xs text-primary hover:text-primary-hover font-medium disabled:opacity-50"
                disabled={!isAdmin}
              >
                + Add Project
              </button>
              {showLinkDropdown && (
                <div className="absolute right-0 top-8 z-10 w-64 card border border-gray-200 shadow-lg">
                  {availableProjects.length === 0 ? (
                    <div className="text-xs text-slate-500 p-2">No available projects</div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {availableProjects.map((p) => (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => handleLinkProject(p._id)}
                          className="w-full text-left px-3 py-2 text-xs text-slate-600 hover:bg-gray-200/50 rounded-lg transition-colors"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {linkedProjects.length === 0 ? (
            <div className="text-xs text-slate-500 italic">No projects linked yet</div>
          ) : (
            <div className="space-y-1.5">
              {linkedProjects.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-gray-200 bg-white/50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-600 truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-500">{p.status}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUnlinkProject(p._id)}
                    className="text-rose-400 hover:text-rose-300 text-xs shrink-0 ml-2 disabled:opacity-50"
                    disabled={!isAdmin}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Link to={`/goals/${id}`} className="btn-secondary">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || !isAdmin}
            className="btn-primary disabled:opacity-50 min-w-[140px]"
          >
            {saving ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Updating...
              </span>
            ) : (
              'Update Goal'
            )}
          </button>
        </div>
      </form>
    </PageShell>
  );
}

export default EditGoal;
