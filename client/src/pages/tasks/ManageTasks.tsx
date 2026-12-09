import { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  ClipboardList,
  GanttChart,
  Timer,
  RefreshCw,
  Plus,
  Pencil,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  FolderKanban,
  ChevronDown,
} from 'lucide-react';
import { UserContext } from '../../context/UserContext';
import { useSocket } from '../../context/SocketContext';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import PageShell from '../../components/common/PageShell';
import FilterToolbar from '../../components/common/FilterToolbar';
import TaskBoard from '../../components/tasks/TaskBoard';
import TaskCard from '../../components/tasks/TaskCard';
import CreateTask from './CreateTask';
import { EditProjectModal } from '../projects/EditProject';
import type { Task, User, TaskStatus, Project, TaskTemplate } from '../../types';

interface TaskWithAssignee extends Task {
  assignedTo: User & { profileImageUrl?: string };
}

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'Pending', label: 'Pending' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'In Review', label: 'In Review' },
  { value: 'Completed', label: 'Completed' },
];

function ManageTasks() {
  const { user, isAdmin } = useContext(UserContext);
  const { socket } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const urlProjectId = searchParams.get('projectId') || '';

  const [tasks, setTasks] = useState<TaskWithAssignee[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters & sorting
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [projectFilter, setProjectFilter] = useState(urlProjectId);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'status' | 'assignee'>('dueDate');

  // Project-nested Kanban UI state
  const [groupByProject, setGroupByProject] = useState(!urlProjectId);
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [createTaskProjectId, setCreateTaskProjectId] = useState(urlProjectId);
  const [prefillTemplate, setPrefillTemplate] = useState<TaskTemplate | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  const isProjectScoped = !!urlProjectId;
  const scopedProject = useMemo(
    () => projects.find((p) => p._id === urlProjectId),
    [projects, urlProjectId],
  );

  useEffect(() => {
    setProjectFilter(urlProjectId);
    setGroupByProject(!urlProjectId);
    setCreateTaskProjectId(urlProjectId);
  }, [urlProjectId]);

  useEffect(() => {
    if (!isAdmin) {
      setAssigneeFilter('');
      setMembers([]);
    }
  }, [isAdmin]);

  useEffect(() => {
    const state = location.state as { prefillTemplate?: TaskTemplate } | null;
    if (state?.prefillTemplate) {
      setPrefillTemplate(state.prefillTemplate);
      setCreateTaskProjectId(urlProjectId);
      setShowCreateTask(true);
      navigate(`${location.pathname}${location.search}`, { replace: true, state: {} });
    } else if (searchParams.get('new') === '1' && isAdmin) {
      setCreateTaskProjectId(urlProjectId);
      setShowCreateTask(true);
    }
  }, [location.state, location.pathname, location.search, searchParams, navigate, urlProjectId, isAdmin]);

  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      params.topLevel = 'true';
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (isAdmin && assigneeFilter) params.assignedTo = assigneeFilter;
      if (overdueOnly) params.overdue = 'true';
      if (projectFilter) params.projectId = projectFilter;
      const response = await api.get(apiPaths.TASKS.GET_ALL_TASKS, { params });
      setTasks(response.data.data.tasks);
    } catch {
      setError('Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, assigneeFilter, overdueOnly, projectFilter, isAdmin]);

  const fetchProjects = useCallback(async () => {
    try {
      const response = await api.get(apiPaths.PROJECTS.LIST);
      setProjects(response.data?.data?.projects || []);
    } catch (err) {
      console.error('Error fetching projects:', err);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
    fetchProjects();
    if (isAdmin) {
      api
        .get(apiPaths.USERS.GET_ALL_USERS)
        .then((res) => setMembers(res.data?.users || res.data?.data?.users || []))
        .catch(() => {});
    }
  }, [fetchTasks, fetchProjects, isAdmin]);

  // Live board updates from other users
  useEffect(() => {
    if (!socket) return;
    const onTaskUpdated = (payload: {
      taskId: string;
      action: string;
      task?: TaskWithAssignee;
    }) => {
      if (!payload.task) {
        fetchTasks();
        return;
      }
      const t = payload.task;
      const taskProjId = typeof t.projectId === 'object' ? t.projectId?._id : t.projectId;
      if (projectFilter && String(taskProjId || '') !== projectFilter) {
        fetchTasks();
        return;
      }
      setTasks((prev) => {
        const idx = prev.findIndex((x) => x._id === payload.taskId);
        if (payload.action === 'created' && idx === -1) {
          return [t, ...prev];
        }
        if (idx === -1) return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], ...t };
        return next;
      });
    };
    socket.on('task_updated', onTaskUpdated);
    return () => {
      socket.off('task_updated', onTaskUpdated);
    };
  }, [socket, projectFilter, fetchTasks]);

  const handleStatusUpdate = useCallback(
    async (taskId: string, newStatus: string) => {
      try {
        await api.put(apiPaths.TASKS.UPDATE_TASK_STATUS.replace(':id', taskId), {
          status: newStatus,
        });
        fetchTasks();
      } catch {
        setError('Failed to update task status');
      }
    },
    [fetchTasks],
  );

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = tasks.filter((task) => {
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.description?.toLowerCase().includes(q) ||
        task.assignedTo?.name?.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'dueDate') {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      }
      if (sortBy === 'priority') {
        const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
        return (
          (order[a.priority as keyof typeof order] ?? 4) -
          (order[b.priority as keyof typeof order] ?? 4)
        );
      }
      if (sortBy === 'assignee') {
        return (a.assignedTo?.name || '').localeCompare(b.assignedTo?.name || '');
      }
      const statusOrder = { Pending: 0, 'In Progress': 1, 'In Review': 2, Completed: 3 };
      return (
        (statusOrder[a.status as keyof typeof statusOrder] ?? 4) -
        (statusOrder[b.status as keyof typeof statusOrder] ?? 4)
      );
    });
  }, [tasks, searchTerm, sortBy]);

  const projectGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        project: Project | null;
        name: string;
        status?: string;
        tasks: TaskWithAssignee[];
      }
    >();

    for (const p of projects) {
      map.set(p._id, {
        key: p._id,
        project: p,
        name: p.name,
        status: p.status,
        tasks: [],
      });
    }

    for (const task of filteredTasks) {
      const projObj =
        task.projectId && typeof task.projectId === 'object' ? task.projectId : null;
      const projId = projObj?._id || (typeof task.projectId === 'string' ? task.projectId : '');
      const key = projId || '__unassigned__';

      let bucket = map.get(key);
      if (!bucket) {
        bucket = {
          key,
          project: null,
          name: projObj?.name || (projId ? 'Project Tasks' : 'General / Unassigned Project Tasks'),
          status: projObj?.status,
          tasks: [],
        };
        map.set(key, bucket);
      }
      bucket.tasks.push(task);
    }

    return Array.from(map.values()).filter((g) => g.tasks.length > 0);
  }, [projects, filteredTasks]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const task = filteredTasks.find((t) => t._id === event.active.id);
      setActiveTask(task || null);
    },
    [filteredTasks],
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveTask(null);
      if (!over) return;

      const taskId = String(active.id);
      const overId = String(over.id);
      const [dropGroupKey, dropStatusRaw] = overId.includes('::')
        ? overId.split('::')
        : ['', overId];

      const newStatus = dropStatusRaw as TaskStatus;
      const task = filteredTasks.find((t) => t._id === taskId);
      if (!task) return;

      const currentProjId =
        task.projectId && typeof task.projectId === 'object'
          ? task.projectId._id
          : task.projectId || '';

      if (
        dropGroupKey &&
        dropGroupKey !== '__unassigned__' &&
        dropGroupKey !== currentProjId &&
        isAdmin
      ) {
        try {
          await api.put(apiPaths.TASKS.UPDATE_TASK.replace(':id', taskId), {
            projectId: dropGroupKey,
            status: newStatus,
          });
          await Promise.all([fetchTasks(), fetchProjects()]);
        } catch (err: unknown) {
          setError(getApiErrorMessage(err, 'Failed to move task across projects'));
        }
        return;
      }

      if (task.status !== newStatus) {
        await handleStatusUpdate(taskId, newStatus);
      }
    },
    [filteredTasks, handleStatusUpdate, isAdmin, fetchTasks, fetchProjects],
  );

  if (!user) {
    return (
      <PageShell title="Access Denied" subtitle="You don't have permission to access this page." />
    );
  }

  return (
    <PageShell
      title={isProjectScoped && scopedProject ? scopedProject.name : isAdmin ? 'Manage Tasks' : 'My Tasks'}
      actions={
        <>
          <button
            type="button"
            onClick={() => {
              fetchTasks();
              fetchProjects();
            }}
            className="btn-secondary text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {isAdmin && isProjectScoped && scopedProject && (
            <button
              type="button"
              onClick={() => setEditingProjectId(scopedProject._id)}
              className="btn-secondary text-xs"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Project
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setCreateTaskProjectId(urlProjectId);
                setShowCreateTask(true);
              }}
              className="btn-primary text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Task
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4 sm:space-y-5">
        {error && <div className="alert-error">{error}</div>}

        {/* Project Outcome Context Banner */}
        {isProjectScoped && scopedProject && (
          <div className="card bg-gradient-to-r from-primary/10 via-white to-sky-50/40 border border-primary/20 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                    {scopedProject.status} Project
                  </span>
                  <h2 className="text-base font-bold text-slate-800">{scopedProject.name}</h2>
                </div>
                {scopedProject.description && (
                  <p className="text-xs text-slate-600">{scopedProject.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to={`/projects/${scopedProject._id}/gantt`}
                  className="btn-secondary text-xs shadow-sm"
                >
                  <GanttChart className="w-3.5 h-3.5 text-primary" />
                  Gantt Timeline
                </Link>
                <Link
                  to={`/projects/${scopedProject._id}/sprints`}
                  className="btn-secondary text-xs shadow-sm"
                >
                  <Timer className="w-3.5 h-3.5 text-purple-600" />
                  Agile Sprints
                </Link>
                <Link
                  to="/projects"
                  className="text-xs text-slate-600 hover:text-primary font-semibold px-2 py-1"
                >
                  All Projects →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Reusable Responsive Filter & Search Toolbar */}
        <FilterToolbar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder={isAdmin ? 'Search by title, description, or assignee...' : 'Search my tasks...'}
          filters={[
            {
              id: 'statusFilter',
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: STATUS_OPTIONS,
            },
            {
              id: 'priorityFilter',
              label: 'Priority',
              value: priorityFilter,
              onChange: setPriorityFilter,
              options: [
                { value: '', label: 'All Priorities' },
                { value: 'Critical', label: 'Critical' },
                { value: 'High', label: 'High' },
                { value: 'Medium', label: 'Medium' },
                { value: 'Low', label: 'Low' },
              ],
            },
            ...(isAdmin && members.length > 1
              ? [
                  {
                    id: 'assigneeFilter',
                    label: 'Assignee',
                    value: assigneeFilter,
                    onChange: setAssigneeFilter,
                    options: [
                      { value: '', label: 'All Assignees' },
                      { value: 'me', label: 'Assigned to Me' },
                      ...members.map((m) => ({ value: m._id, label: m.name })),
                    ],
                  },
                ]
              : []),
            ...(!isProjectScoped && projects.length > 0
              ? [
                  {
                    id: 'projectFilter',
                    label: 'Project',
                    value: projectFilter,
                    onChange: setProjectFilter,
                    options: [
                      { value: '', label: 'All Projects' },
                      ...projects.map((p) => ({ value: p._id, label: p.name })),
                    ],
                  },
                ]
              : []),
          ]}
          toggles={[
            {
              id: 'overdueOnly',
              label: 'Overdue Only',
              active: overdueOnly,
              activeTone: 'danger',
              onToggle: () => setOverdueOnly((v) => !v),
            },
          ]}
          sort={{
            value: sortBy,
            onChange: (val) => setSortBy(val as typeof sortBy),
            options: [
              { value: 'dueDate', label: 'Sort: Due Date' },
              { value: 'priority', label: 'Sort: Priority' },
              { value: 'status', label: 'Sort: Status' },
              ...(isAdmin && members.length > 1
                ? [{ value: 'assignee', label: 'Sort: Assignee' }]
                : []),
            ],
          }}
          resultLabel={`${filteredTasks.length} task${filteredTasks.length === 1 ? '' : 's'}`}
          actions={
            !isProjectScoped ? (
              <button
                type="button"
                onClick={() => setGroupByProject((v) => !v)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors flex items-center gap-1.5 ${
                  groupByProject
                    ? 'bg-primary-light text-primary border-primary/25'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
                title="Nest tasks inside their respective projects"
              >
                <FolderKanban className="w-3.5 h-3.5" />
                Nest by Project
              </button>
            ) : null
          }
        />

        {/* Kanban Content */}
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="card text-center py-12">
            <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <div className="text-slate-600 text-sm font-medium">
              {tasks.length === 0
                ? 'No tasks yet. Create your first task to get started.'
                : 'No tasks match your filters.'}
            </div>
          </div>
        ) : (
          <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            {groupByProject && !isProjectScoped ? (
              <div className="space-y-5">
                {projectGroups.map((group) => {
                  const isCollapsed = Boolean(collapsedProjects[group.key]);
                  const doneCount = group.tasks.filter((t) => t.status === 'Completed').length;
                  const pct =
                    group.tasks.length > 0 ? Math.round((doneCount / group.tasks.length) * 100) : 0;

                  return (
                    <div
                      key={group.key}
                      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedProjects((prev) => ({
                                ...prev,
                                [group.key]: !prev[group.key],
                              }))
                            }
                            className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-600 transition-colors"
                            title={isCollapsed ? 'Expand project tasks' : 'Collapse project tasks'}
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform ${
                                isCollapsed ? '-rotate-90' : ''
                              }`}
                            />
                          </button>
                          <FolderKanban className="w-4 h-4 text-primary shrink-0" />
                          {group.project ? (
                            <Link
                              to={`/projects/${group.project._id}`}
                              className="text-sm font-bold text-slate-800 hover:text-primary truncate"
                            >
                              {group.name}
                            </Link>
                          ) : (
                            <span className="text-sm font-bold text-slate-700 truncate">
                              {group.name}
                            </span>
                          )}
                          {group.status && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-white border border-slate-200 text-slate-600">
                              {group.status}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <div className="flex items-center gap-2 text-xs text-slate-600 font-semibold">
                            <span className="tabular-nums">
                              {doneCount}/{group.tasks.length} done ({pct}%)
                            </span>
                            <div className="w-20 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          {group.project && (
                            <>
                              <Link
                                to={`/projects/${group.project._id}/sprints`}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-primary hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                                title="Project Sprints"
                              >
                                <Timer className="w-3.5 h-3.5" />
                              </Link>
                              <Link
                                to={`/projects/${group.project._id}/gantt`}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-primary hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                                title="Project Gantt"
                              >
                                <GanttChart className="w-3.5 h-3.5" />
                              </Link>
                            </>
                          )}

                          {isAdmin && group.project && (
                            <button
                              type="button"
                              onClick={() => {
                                setCreateTaskProjectId(group.project!._id);
                                setShowCreateTask(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary-light text-primary hover:bg-primary/15 text-xs font-bold transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add Task
                            </button>
                          )}
                        </div>
                      </div>

                      {!isCollapsed && (
                        <div className="p-3.5">
                          <TaskBoard
                            tasks={group.tasks}
                            droppablePrefix={group.key}
                            onTaskClick={(taskId) => navigate(`/tasks/${taskId}`)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 min-w-0">
                <TaskBoard
                  tasks={filteredTasks}
                  showProjectBadge={!isProjectScoped}
                  onTaskClick={(taskId) => navigate(`/tasks/${taskId}`)}
                />
              </div>
            )}
            <DragOverlay>
              {activeTask ? (
                <div className="rotate-2 opacity-90">
                  <TaskCard task={activeTask} showProjectBadge={!isProjectScoped} />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      <CreateTask
        isOpen={showCreateTask}
        onClose={() => {
          setShowCreateTask(false);
          setPrefillTemplate(null);
          setCreateTaskProjectId(urlProjectId);
        }}
        defaultProjectId={createTaskProjectId || urlProjectId}
        prefillTemplate={prefillTemplate}
        onCreated={() => {
          void fetchTasks();
          void fetchProjects();
        }}
      />
      <EditProjectModal
        isOpen={!!editingProjectId}
        projectId={editingProjectId}
        onClose={() => setEditingProjectId(null)}
        onUpdated={() => {
          fetchProjects();
          fetchTasks();
        }}
      />
    </PageShell>
  );
}

export default ManageTasks;
