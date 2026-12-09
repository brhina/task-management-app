import { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Zap,
  Target,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  LayoutGrid,
  List,
  GitFork,
  Plus,
  User as UserIcon,
  ChevronRight,
  Folder,
  Layers,
  RefreshCw,
} from 'lucide-react';
import PageShell from '../../components/common/PageShell';
import FilterToolbar from '../../components/common/FilterToolbar';
import AdvancedTable, { RowActions, type Column } from '../../components/common/AdvancedTable';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import CreateGoal from './CreateGoal';
import {
  GOAL_CATEGORIES,
  GOAL_STATUSES,
  GOAL_STATUS_COLORS,
  GOAL_TIMEFRAMES,
  TIMEFRAME_COLORS,
} from '../../constants/goalMeta';
import type { Goal, KeyResult } from '../../types';

const TIMEFRAMES = GOAL_TIMEFRAMES.map((t) => t.value);
const STATUSES = GOAL_STATUSES;
const CATEGORIES = GOAL_CATEGORIES;

function Goals() {
  const { user, isAdmin } = useContext(UserContext);
  const navigate = useNavigate();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [timeframeFilter, setTimeframeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // View Mode: 'grid' | 'table' | 'tree'
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'tree'>('grid');
  const [showCreateGoal, setShowCreateGoal] = useState(false);

  // Key Results map for Tree View
  const [goalKRsMap, setGoalKRsMap] = useState<Record<string, KeyResult[]>>({});

  const fetchGoals = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(apiPaths.GOALS.LIST);
      const fetchedGoals: Goal[] = res.data?.data?.goals || [];
      setGoals(fetchedGoals);

      // Fetch Key Results for each goal to display progress & tree alignment accurately
      const krMap: Record<string, KeyResult[]> = {};
      await Promise.all(
        fetchedGoals.map(async (g) => {
          try {
            const krRes = await api.get(apiPaths.KEY_RESULTS.LIST, { params: { objectiveId: g._id } });
            krMap[g._id] = krRes.data?.data || [];
          } catch {
            krMap[g._id] = [];
          }
        })
      );
      setGoalKRsMap(krMap);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to load goals'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGoals();
  }, []);

  const filteredGoals = useMemo(() => {
    return goals.filter((g) => {
      const matchesTimeframe = !timeframeFilter || g.timeframe === timeframeFilter;
      const matchesStatus = !statusFilter || (g.status || 'On Track') === statusFilter;
      const matchesCategory = !categoryFilter || (g.category || 'Company') === categoryFilter;
      const matchesSearch =
        !searchTerm ||
        g.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.objective?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.metric?.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesTimeframe && matchesStatus && matchesCategory && matchesSearch;
    });
  }, [goals, timeframeFilter, statusFilter, categoryFilter, searchTerm]);

  if (!user) {
    return (
      <PageShell title="Please Log In" subtitle="You need to be logged in to view goals." />
    );
  }

  return (
    <PageShell
      title="Goals & OKRs"
      actions={
        <>
          <button type="button" onClick={fetchGoals} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setShowCreateGoal(true)} className="btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" />
              Create Goal
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {error && <div className="alert-error">{error}</div>}

        {/* Controls & Filter Toolbar with View Switcher */}
        <FilterToolbar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search OKRs by objective, metric..."
          filters={[
            {
              id: 'statusFilter',
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: '', label: 'All Statuses' },
                ...STATUSES.map((s) => ({ value: s, label: s })),
              ],
            },
            {
              id: 'categoryFilter',
              label: 'Category',
              value: categoryFilter,
              onChange: setCategoryFilter,
              options: [
                { value: '', label: 'All Categories' },
                ...CATEGORIES.map((c) => ({ value: c, label: c })),
              ],
            },
            {
              id: 'timeframeFilter',
              label: 'Timeframe',
              value: timeframeFilter,
              onChange: setTimeframeFilter,
              options: [
                { value: '', label: 'All Timeframes' },
                ...TIMEFRAMES.map((t) => ({ value: t, label: t })),
              ],
            },
          ]}
          actions={
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Table View"
              >
                <List className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  viewMode === 'tree'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Hierarchy Alignment View"
              >
                <GitFork className="w-3.5 h-3.5" />
                <span>Alignment</span>
              </button>
            </div>
          }
        />

        {/* Content Views */}
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          </div>
        ) : filteredGoals.length === 0 ? (
          <div className="card text-center py-16">
            <Zap className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-700">No OKRs found</h3>
            {goals.length > 0 && (
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No goals match your current filters.
              </p>
            )}
            {isAdmin && goals.length === 0 && (
              <button
                type="button"
                onClick={() => setShowCreateGoal(true)}
                className="btn-primary text-sm mt-4 inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Create Goal
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          /* Grid View Cards */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGoals.map((g) => {
              const krs = goalKRsMap[g._id] || [];
              let progress = 0;
              if (krs.length > 0) {
                progress = Math.round(krs.reduce((acc, k) => acc + (k.progressPercent || 0), 0) / krs.length);
              } else if (g.targetValue) {
                progress = Math.min(100, Math.round(((g.currentValue || 0) / g.targetValue) * 100));
              }

              const ownerName = typeof g.ownerId === 'object' && g.ownerId ? g.ownerId.name : 'Unassigned';

              return (
                <div
                  key={g._id}
                  onClick={() => navigate(`/goals/${g._id}`)}
                  className="card hover:shadow-md hover:border-slate-300 transition-all cursor-pointer flex flex-col justify-between p-4 group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                            GOAL_STATUS_COLORS[g.status] || GOAL_STATUS_COLORS['On Track']
                          }`}
                        >
                          {g.status || 'On Track'}
                        </span>
                        <span
                          className={`inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                            TIMEFRAME_COLORS[g.timeframe] || TIMEFRAME_COLORS.Custom
                          }`}
                        >
                          {g.timeframe}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {g.category || 'Company'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-800 group-hover:text-primary transition-colors line-clamp-2">
                        {g.title}
                      </h3>
                      {g.objective && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{g.objective}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-slate-100 mt-4">
                    {/* Progress Bar */}
                    <div>
                      <div className="flex justify-between items-center text-xs text-slate-600 mb-1">
                        <span className="text-[11px] font-medium text-slate-500">Progress</span>
                        <span className="font-bold text-slate-800 tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-500 transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                      <div className="flex items-center gap-1.5">
                        <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-slate-600 font-medium truncate max-w-[120px]">
                          {ownerName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Layers className="w-3.5 h-3.5" />
                        <span>{krs.length} Key Results</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'table' ? (
          /* Table View */
          (() => {
            const goalColumns: Column<Goal>[] = [
              {
                key: 'title',
                header: 'Title & Objective',
                sortable: true,
                render: (g) => (
                  <div>
                    <Link
                      to={`/goals/${g._id}`}
                      className="text-sm font-bold text-slate-800 hover:text-primary transition-colors block"
                    >
                      {g.title}
                    </Link>
                    {g.objective && (
                      <span className="text-xs text-slate-500 line-clamp-1 block mt-0.5">
                        {g.objective}
                      </span>
                    )}
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                sortable: true,
                render: (g) => (
                  <span
                    className={`inline-flex px-2 py-0.5 text-[11px] font-semibold rounded-full border ${
                      GOAL_STATUS_COLORS[g.status] || GOAL_STATUS_COLORS['On Track']
                    }`}
                  >
                    {g.status || 'On Track'}
                  </span>
                ),
              },
              {
                key: 'category',
                header: 'Category',
                sortable: true,
                render: (g) => (
                  <span className="text-xs text-slate-600 font-medium">
                    {g.category || 'Company'}
                  </span>
                ),
              },
              {
                key: 'timeframe',
                header: 'Timeframe',
                sortable: true,
                render: (g) => (
                  <span
                    className={`inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                      TIMEFRAME_COLORS[g.timeframe] || TIMEFRAME_COLORS.Custom
                    }`}
                  >
                    {g.timeframe}
                  </span>
                ),
              },
              {
                key: 'progress',
                header: 'Progress',
                sortable: true,
                render: (g) => {
                  const krs = goalKRsMap[g._id] || [];
                  let pct = 0;
                  if (krs.length > 0) {
                    pct = Math.round(krs.reduce((a, b) => a + (b.progressPercent || 0), 0) / krs.length);
                  } else if (g.targetValue) {
                    pct = Math.min(100, Math.round(((g.currentValue || 0) / g.targetValue) * 100));
                  }
                  return (
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-primary to-emerald-500 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-700 tabular-nums">{pct}%</span>
                    </div>
                  );
                },
              },
              {
                key: 'actions',
                header: 'Actions',
                className: 'w-[50px]',
                render: (g) => (
                  <RowActions
                    items={[
                      { label: 'View Details', onClick: () => navigate(`/goals/${g._id}`) },
                      { label: 'Edit Goal', onClick: () => navigate(`/goals/${g._id}/edit`) },
                    ]}
                  />
                ),
              },
            ];
            return (
              <AdvancedTable
                data={filteredGoals}
                columns={goalColumns}
                onRowClick={(g) => navigate(`/goals/${g._id}`)}
                emptyMessage="No goals match your filters."
                emptyIcon={<Zap className="w-12 h-12 text-slate-300 mx-auto mb-3" />}
              />
            );
          })()
        ) : (
          /* Tree View */
          <div className="space-y-4">
            {filteredGoals.map((g) => (
              <div key={g._id} className="card p-4">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-3 border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Target className="w-4 h-4 text-primary shrink-0" />
                    <Link to={`/goals/${g._id}`} className="text-sm font-bold text-slate-800 hover:text-primary truncate">
                      {g.title}
                    </Link>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${GOAL_STATUS_COLORS[g.status] || GOAL_STATUS_COLORS['On Track']}`}>
                    {g.status || 'On Track'}
                  </span>
                </div>

                <div className="pl-3 sm:pl-4 space-y-2 border-l-2 border-slate-200 ml-1 sm:ml-2">
                  {(goalKRsMap[g._id] || []).length === 0 ? (
                    <div className="text-xs text-slate-400 italic">No Key Results added yet.</div>
                  ) : (
                    (goalKRsMap[g._id] || []).map((kr) => (
                      <div key={kr._id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="font-semibold text-slate-700 break-words">{kr.title}</span>
                        </div>
                        <span className="font-bold text-slate-800 tabular-nums shrink-0">{kr.progressPercent || 0}%</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CreateGoal
        isOpen={showCreateGoal}
        onClose={() => setShowCreateGoal(false)}
        onCreated={fetchGoals}
      />
    </PageShell>
  );
}

export default Goals;
