import { useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Zap, AlertTriangle, Users, Lightbulb, RefreshCw, Target, TrendingUp,
  AlertCircle, CheckCircle2, ChevronRight, Download, Filter, Layers,
  Calendar, ArrowUpRight, Play, ShieldAlert, Sparkles, Check, FileText
} from 'lucide-react';
import PageShell from '../../components/common/PageShell';
import NavTabs from '../../components/common/NavTabs';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import { getPriorityColor, getStatusColor } from '../../constants/taskStatus';
import WorkOSHealthGauge from '../../components/workos/WorkOSHealthGauge';
import WorkloadHeatmap from '../../components/workos/WorkloadHeatmap';
import WorkOSActionModal from '../../components/workos/WorkOSActionModal';
import AutomationRulesPanel from '../../components/workos/AutomationRulesPanel';

interface WorkOSTaskItem {
  _id: string;
  title: string;
  status: string;
  dueDate?: string;
  effortHours?: number;
  blocked?: boolean;
  assignedTo?: { _id?: string; name?: string } | null;
  priority?: { score?: number; level?: string };
  risk?: { score?: number; level?: string; reasons?: string[] };
}

interface WorkOSActionItem {
  id: string;
  type: string;
  title: string;
  description: string;
  targetCount?: number;
  impactScore?: string;
}

interface WorkOSScopeRef {
  _id: string;
  name: string;
  status?: string;
  role?: string;
}

interface WorkOSGoalRef {
  _id?: string;
  title?: string;
}

interface WorkOSWorkloadMember {
  userId: string;
  name: string;
  email: string;
  activeTaskCount: number;
  assignedHours: number;
  capacityHours: number;
  utilizationRate: number;
  status: 'Optimal' | 'Overloaded' | 'Available';
}

interface WorkOSData {
  health?: {
    score: number;
    status: 'on_track' | 'at_risk' | 'delayed' | 'critical';
    executionScore: number;
    velocityScore: number;
    riskScore: number;
    alignmentScore: number;
  };
  estimated_effort?: { hours?: number };
  tasks?: WorkOSTaskItem[];
  interactive_actions?: WorkOSActionItem[];
  next_best_actions?: string[];
  objective?: string;
  goal_alignment?: {
    score?: number;
    related_goals?: WorkOSGoalRef[];
  };
  risk?: {
    risks?: string[];
    mitigations?: string[];
  };
  recommendations?: string[];
  bottlenecks?: Array<{ taskId: string; title?: string; blockedDependents?: number }>;
  workload?: {
    members?: WorkOSWorkloadMember[];
    capacity_utilization?: number;
    overloadedCount?: number;
  };
  critical_path?: string[];
  suggested_schedule?: Array<{ suggestion: string }>;
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadCsv(filename: string, tasks: WorkOSTaskItem[]) {
  if (!tasks || tasks.length === 0) return;
  const headers = ['ID', 'Title', 'Status', 'Priority Score', 'Risk Score', 'Assigned To', 'Due Date', 'Effort (h)', 'Blocked'];
  const rows = tasks.map((t) => [
    t._id,
    `"${(t.title || '').replace(/"/g, '""')}"`,
    t.status,
    t.priority?.score ?? 0,
    t.risk?.score ?? 0,
    `"${t.assignedTo?.name || 'Unassigned'}"`,
    t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '',
    t.effortHours ?? 0,
    t.blocked ? 'Yes' : 'No',
  ]);
  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function WorkOS() {
  const { user, isAdmin } = useContext(UserContext);

  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [data, setData] = useState<WorkOSData | null>(null);
  const [runningDaily, setRunningDaily] = useState(false);

  // Scope switcher state
  const [scopes, setScopes] = useState<{ projects: WorkOSScopeRef[]; members: WorkOSScopeRef[] }>({
    projects: [],
    members: [],
  });
  const [scopeType, setScopeType] = useState<'all' | 'project' | 'user'>('all');
  const [selectedScopeId, setSelectedScopeId] = useState<string>('');

  // Active Tab
  const [activeTab, setActiveTab] = useState<'overview' | 'workload' | 'matrix' | 'schedule' | 'automations'>('overview');

  // Interactive Action Modal
  const [selectedAction, setSelectedAction] = useState<WorkOSActionItem | null>(null);

  // Default members to their own personal operational view
  useEffect(() => {
    if (!isAdmin && user?._id) {
      setScopeType('user');
      setSelectedScopeId(user._id);
    }
  }, [isAdmin, user?._id]);

  // Reset restricted admin tab if user is not an admin
  useEffect(() => {
    if (!isAdmin && activeTab === 'automations') {
      setActiveTab('overview');
    }
  }, [isAdmin, activeTab]);

  useEffect(() => {
    const fetchScopes = async () => {
      try {
        const res = await api.get(apiPaths.WORKOS.SCOPES);
        setScopes(res.data?.data || { projects: [], members: [] });
      } catch {
        // Fallback silently if scopes endpoint not ready
      }
    };
    if (user) fetchScopes();
  }, [user]);

  // Fetch WorkOS Summary data based on selected scope
  const fetchData = useCallback(async (forceRefresh = false) => {
    if (!user) return;
    try {
      setLoading(true);
      setError('');

      const effectiveScope = !isAdmin ? 'user' : scopeType;
      const effectiveTargetId =
        !isAdmin
          ? user._id
          : effectiveScope === 'all'
            ? undefined
            : selectedScopeId || undefined;

      const res = await api.get(apiPaths.WORKOS.SUMMARY, {
        params: {
          scope: effectiveScope,
          ...(effectiveTargetId ? { targetId: effectiveTargetId } : {}),
          ...(forceRefresh ? { refresh: 'true' } : {}),
        },
      });
      setData(res.data?.data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to load WorkOS analytics'));
    } finally {
      setLoading(false);
    }
  }, [scopeType, selectedScopeId, isAdmin, user]);

  useEffect(() => {
    if (user) fetchData(false);
  }, [user, fetchData]);

  // Daily summary trigger
  const handleRunDaily = async () => {
    try {
      setRunningDaily(true);
      setSuccessMsg('');
      await api.post(apiPaths.AUTOMATION.DAILY_SUMMARY_JOB);
      setSuccessMsg('Daily WorkOS summary job completed!');
      await fetchData(true);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to run daily summary job'));
    } finally {
      setRunningDaily(false);
    }
  };

  // Memoized task filters
  const topTasks = useMemo(() => {
    const tasks = data?.tasks || [];
    return tasks
      .filter((t) => t.status !== 'Completed')
      .sort((a, b) => (b?.priority?.score || 0) - (a?.priority?.score || 0));
  }, [data]);

  if (!user) {
    return <PageShell title="Please Log In" subtitle="You need to be logged in to view WorkOS." />;
  }

  return (
    <PageShell
      title="WorkOS Control Center"
      actions={
        <>
          <button type="button" onClick={() => fetchData(true)} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleRunDaily}
              disabled={runningDaily}
              className="btn-primary text-xs disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {runningDaily ? 'Running Sync…' : 'Run Daily Sync'}
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadJson('workos-executive-summary.json', data)}
            className="btn-secondary text-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => downloadCsv('workos-tasks-matrix.csv', data?.tasks || [])}
            className="btn-secondary text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Scope Switcher Bar */}
        {isAdmin && (
          <div className="card bg-white border border-gray-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Filter className="w-4 h-4 text-primary shrink-0" />
              <span>Analytics Scope</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                {(['all', 'project', 'user'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setScopeType(type);
                      if (type === 'all') setSelectedScopeId('');
                      if (type === 'project' && scopes.projects.length > 0) {
                        setSelectedScopeId(scopes.projects[0]._id);
                      }
                      if (type === 'user' && scopes.members.length > 0) {
                        setSelectedScopeId(scopes.members[0]._id);
                      }
                    }}
                    className={`px-3 py-1 rounded-lg transition-colors ${
                      scopeType === type
                        ? 'bg-white text-primary shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type === 'all' ? 'All Projects' : type === 'project' ? 'Project' : 'Member'}
                  </button>
                ))}
              </div>

              {scopeType === 'project' && scopes.projects.length > 0 && (
                <select
                  value={selectedScopeId}
                  onChange={(e) => setSelectedScopeId(e.target.value)}
                  className="input-field text-xs py-1.5 w-full sm:w-auto sm:min-w-[190px]"
                >
                  {scopes.projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.status})
                    </option>
                  ))}
                </select>
              )}

              {scopeType === 'user' && scopes.members.length > 0 && (
                <select
                  value={selectedScopeId}
                  onChange={(e) => setSelectedScopeId(e.target.value)}
                  className="input-field text-xs py-1.5 w-full sm:w-auto sm:min-w-[190px]"
                >
                  {scopes.members.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}

        {/* Toast / Feedback Messages */}
        {error && (
          <div className="alert-error flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-rose-500 font-bold ml-2">×</button>
          </div>
        )}
        {successMsg && (
          <div className="alert alert-success flex items-center justify-between text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 p-3 rounded-xl">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {successMsg}
            </span>
            <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-700 font-bold ml-2">×</button>
          </div>
        )}

        {/* Loading Spinner */}
        {loading ? (
          <div className="card p-16 flex flex-col items-center justify-center text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-slate-200 border-t-primary mb-4" />
            <h3 className="text-base font-bold text-slate-800">Loading WorkOS Analytics</h3>
          </div>
        ) : (
          <>
            {/* Health Score Gauge Hero Banner */}
            <WorkOSHealthGauge health={data?.health} />

            {/* Navigation Tabs (Horizontally Scrollable on Mobile) */}
            <NavTabs<'overview' | 'workload' | 'matrix' | 'schedule' | 'automations'>
              tabs={[
                { id: 'overview', label: 'Executive Overview', icon: Sparkles },
                { id: 'workload', label: 'Team Workload & Capacity', icon: Users },
                { id: 'matrix', label: 'Priorities & Risk Matrix', icon: Zap },
                { id: 'schedule', label: 'Schedule & Critical Path', icon: Calendar },
                ...(isAdmin ? [{ id: 'automations' as const, label: 'Automations & Rules', icon: RefreshCw }] : []),
              ]}
              activeTab={activeTab}
              onChange={setActiveTab}
            />

            {/* TAB CONTENT 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Left Column: Actions & Recommendations */}
                <div className="lg:col-span-2 space-y-5">
                  {/* Interactive Quick-Actions */}
                  <div className="card bg-white border border-gray-200 p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 font-bold">
                          <Zap className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-800">WorkOS Next Best Actions</h3>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Action Cards */}
                    {(data?.interactive_actions || []).length > 0 ? (
                      <div className="space-y-3">
                        {(data?.interactive_actions || []).map((act) => (
                          <div
                            key={act.id}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-primary/40 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary uppercase">
                                  {act.impactScore}
                                </span>
                                <h4 className="text-sm font-bold text-slate-800">{act.title}</h4>
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed">{act.description}</p>
                            </div>

                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setSelectedAction(act)}
                                className="btn btn-primary text-xs px-3.5 py-2 font-bold shrink-0 flex items-center gap-1.5 shadow-sm"
                              >
                                Execute
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {(data?.next_best_actions || []).map((a: string, idx: number) => (
                          <li key={idx} className="flex gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
                            <span className="shrink-0 w-5 h-5 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[10px] font-bold">
                              {idx + 1}
                            </span>
                            <span className="text-slate-700 font-medium">{a}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Objective & Strategic Alignment */}
                  <div className="card bg-white border border-gray-200 p-5">
                    <h3 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-2">
                      <Target className="w-4 h-4 text-purple-600" />
                      Executive Objective & Goal Alignment
                    </h3>
                    <p className="text-xs text-slate-600 mb-4">{data?.objective}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400">Strategic Alignment Score</span>
                        <div className="text-2xl font-black text-slate-800 mt-1">{data?.goal_alignment?.score ?? 0}%</div>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400">Linked Strategic OKRs</span>
                        <div className="text-xs font-semibold text-slate-700 mt-1 space-y-1">
                          {(data?.goal_alignment?.related_goals || []).length > 0 ? (
                            (data?.goal_alignment?.related_goals || []).slice(0, 3).map((g, i) => (
                              <div key={i} className="flex items-center gap-1.5 text-slate-700">
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="truncate">{g.title || `OKR Goal #${i + 1}`}</span>
                              </div>
                            ))
                          ) : (
                            <span className="text-slate-400 italic">No specific goals linked</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Risks & Mitigations */}
                <div className="space-y-5">
                  <div className="card bg-white border border-gray-200 p-5">
                    <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-500" />
                      Risk Index & Mitigations
                    </h3>

                    <div className="space-y-4">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-rose-600 font-bold mb-2">
                          Identified Risks ({data?.risk?.risks?.length ?? 0})
                        </div>
                        {(data?.risk?.risks || []).length === 0 ? (
                          <div className="text-xs text-emerald-600 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200 flex items-center gap-2 font-medium">
                            <CheckCircle2 className="w-4 h-4" />
                            No critical operational risks detected.
                          </div>
                        ) : (
                          <ul className="space-y-2">
                            {(data?.risk?.risks || []).map((r: string, idx: number) => (
                              <li key={idx} className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-100 flex items-start gap-2">
                                <span className="text-rose-500 font-bold">•</span>
                                <span className="font-medium">{r}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100">
                        <div className="text-[10px] uppercase tracking-wider text-emerald-600 font-bold mb-2">
                          Recommended Mitigations
                        </div>
                        <ul className="space-y-2">
                          {(data?.risk?.mitigations || []).map((m: string, idx: number) => (
                            <li key={idx} className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100 flex items-start gap-2">
                              <span className="text-emerald-500 font-bold">✓</span>
                              <span>{m}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="card bg-white border border-gray-200 p-5">
                    <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-purple-600" />
                      Efficiency Recommendations
                    </h3>
                    <ul className="space-y-2">
                      {(data?.recommendations || []).map((r: string, idx: number) => (
                        <li key={idx} className="text-xs text-slate-600 flex gap-2">
                          <span className="text-purple-500 font-bold">•</span>
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT 2: TEAM WORKLOAD */}
            {activeTab === 'workload' && (
              <WorkloadHeatmap
                members={data?.workload?.members || []}
                overallUtilization={data?.workload?.capacity_utilization ?? 0}
                overloadedCount={data?.workload?.overloadedCount ?? 0}
                onRebalanceClick={() =>
                  setSelectedAction({
                    id: 'rebalance_workload',
                    type: 'rebalance_workload',
                    title: 'Smart Workload Rebalance',
                    description: 'Reassign unstarted tasks from overloaded team members to members with open capacity.',
                    impactScore: 'Workload Safety',
                  })
                }
                canManage={isAdmin}
              />
            )}

            {/* TAB CONTENT 3: PRIORITIES & RISK MATRIX */}
            {activeTab === 'matrix' && (
              <div className="space-y-4">
                <div className="card bg-white border border-gray-200 p-0 overflow-hidden">
                  <div className="px-4 sm:px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Priority Ranked Task Matrix</h3>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">{topTasks.length} Active Tasks</span>
                  </div>

                  {topTasks.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 text-sm">No active tasks in scope.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[680px]">
                        <thead>
                          <tr className="bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            <th className="py-3 px-4">Rank & Task</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4">Priority Score</th>
                            <th className="py-3 px-4">Risk Index</th>
                            <th className="py-3 px-4">Assignee</th>
                            <th className="py-3 px-4">Due Date</th>
                            <th className="py-3 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-xs">
                          {topTasks.map((t, idx) => (
                            <tr key={t._id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-extrabold flex items-center justify-center text-[10px] shrink-0">
                                    #{idx + 1}
                                  </span>
                                  <div>
                                    <Link to={`/tasks/${t._id}`} className="font-semibold text-slate-800 hover:text-primary transition-colors">
                                      {t.title}
                                    </Link>
                                    {t.blocked && (
                                      <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold uppercase">
                                        Blocked
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-4">
                                <span className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded ${getStatusColor(t.status)}`}>
                                  {t.status}
                                </span>
                              </td>

                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-slate-800">{t.priority?.score ?? 0}</span>
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${getPriorityColor(t.priority?.level || 'Medium')}`}>
                                    {t.priority?.level || 'Medium'}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3 px-4">
                                <span className={`font-bold ${(t.risk?.score ?? 0) > 60 ? 'text-rose-600' : 'text-slate-600'}`}>
                                  {t.risk?.score ?? 0} / 100
                                </span>
                              </td>

                              <td className="py-3 px-4 font-medium text-slate-700">
                                {t.assignedTo?.name || 'Unassigned'}
                              </td>

                              <td className="py-3 px-4 text-slate-600 font-medium">
                                {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}
                              </td>

                              <td className="py-3 px-4 text-right">
                                <Link to={`/tasks/${t._id}`} className="text-primary hover:text-primary-hover font-semibold">
                                  View →
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT 4: SCHEDULE & CRITICAL PATH */}
            {activeTab === 'schedule' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Critical Path Flow */}
                <div className="card bg-white border border-gray-200 p-5">
                  <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                    Critical Path Sequence
                  </h3>

                  {(data?.critical_path || []).length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-xl">
                      No dependent critical path sequence detected.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {(data?.critical_path || []).map((taskId, idx) => {
                        const task = (data?.tasks || []).find((t) => t._id === taskId);
                        return (
                          <div key={taskId} className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-full bg-primary text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-sm">
                              {idx + 1}
                            </div>
                            <div className="flex-1 bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 min-w-0">
                              <Link to={`/tasks/${taskId}`} className="text-xs font-bold text-slate-800 hover:text-primary truncate">
                                {task?.title || `Task #${taskId}`}
                              </Link>
                              <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                                {task?.effortHours ?? 1}h effort
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Dependency Bottlenecks */}
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <h4 className="text-xs font-bold text-slate-700 mb-2.5 flex items-center gap-1.5 uppercase tracking-wider">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                      Dependency Bottlenecks ({data?.bottlenecks?.length ?? 0})
                    </h4>
                    {(data?.bottlenecks || []).length === 0 ? (
                      <div className="p-3 text-center text-emerald-600 text-xs bg-emerald-50 rounded-xl border border-emerald-200/70">
                        No dependency bottlenecks slowing down downstream work.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {(data?.bottlenecks || []).map((b) => (
                          <div
                            key={b.taskId}
                            className="bg-rose-50/70 border border-rose-200/80 p-2.5 rounded-xl flex items-center justify-between gap-2"
                          >
                            <Link
                              to={`/tasks/${b.taskId}`}
                              className="text-xs font-bold text-slate-800 hover:text-primary truncate"
                            >
                              {b.title || `Task #${b.taskId}`}
                            </Link>
                            <span className="text-[10px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded-full border border-rose-200 shrink-0">
                              Blocks {b.blockedDependents ?? 0} task{(b.blockedDependents ?? 0) === 1 ? '' : 's'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Suggested Deep Work Schedule */}
                <div className="card bg-white border border-gray-200 p-5">
                  <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-primary" />
                    Suggested Deep-Work Calendar Blocks
                  </h3>

                  {(data?.suggested_schedule || []).length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-xl">
                      No schedule suggestions available.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {(data?.suggested_schedule || []).map((s, idx) => (
                        <div key={idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-primary/10 text-primary font-bold text-xs shrink-0">
                            #{idx + 1}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-800">{s.suggestion}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT 5: AUTOMATIONS & RULES */}
            {isAdmin && activeTab === 'automations' && (
              <AutomationRulesPanel
                canManage={isAdmin}
                onStatusMessage={(msg) => setSuccessMsg(msg)}
              />
            )}
          </>
        )}
      </div>

      {/* Interactive Quick Action Modal */}
      {selectedAction && (
        <WorkOSActionModal
          action={selectedAction}
          onClose={() => setSelectedAction(null)}
          onSuccess={(msg) => {
            setSuccessMsg(msg);
            fetchData(true);
          }}
        />
      )}
    </PageShell>
  );
}
