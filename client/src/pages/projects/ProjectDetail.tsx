import { useState, useEffect, useContext, useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit2,
  Flag,
  FolderKanban,
  GanttChart,
  Layers,
  Plus,
  Target,
  UsersRound,
  Zap,
} from 'lucide-react';
import PageShell from '../../components/common/PageShell';
import NavTabs from '../../components/common/NavTabs';
import FilterToolbar from '../../components/common/FilterToolbar';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ProjectFormModal from '../../components/projects/ProjectFormModal';
import TaskBoard from '../../components/tasks/TaskBoard';
import TaskCard from '../../components/tasks/TaskCard';
import CreateTask from '../tasks/CreateTask';
import MilestoneModal from '../../components/milestones/MilestoneModal';
import SprintModal from '../../components/sprints/SprintModal';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import { TASK_STATUS } from '../../constants/taskStatus';
import { isOverdue } from '../../utils/dateUtils';
import type { Goal, Milestone, Project, Sprint, Task, TaskStatus } from '../../types';

type HubTab = 'tasks' | 'milestones' | 'sprints' | 'overview';

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useContext(UserContext);

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [linkedGoals, setLinkedGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<HubTab>('tasks');

  // Project tasks Kanban filters
  const [taskSearch, setTaskSearch] = useState('');
  const [sprintFilter, setSprintFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [taskSort, setTaskSort] = useState<'dueDate' | 'priority'>('dueDate');
  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null);

  const [showEditProject, setShowEditProject] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [milestoneModal, setMilestoneModal] = useState<{
    isOpen: boolean;
    milestone: Milestone | null;
  }>({ isOpen: false, milestone: null });
  const [sprintModal, setSprintModal] = useState<{
    isOpen: boolean;
    sprint: Sprint | null;
  }>({ isOpen: false, sprint: null });

  const canManageProject = isAdmin;
  const canCreateTask = isAdmin;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const fetchHubData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError('');
      const [projRes, milestonesRes, sprintsRes] = await Promise.all([
        api.get(apiPaths.PROJECTS.GET_BY_ID.replace(':id', id)),
        api.get(apiPaths.MILESTONES.LIST, { params: { projectId: id } }).catch(() => ({ data: { data: [] } })),
        api.get(apiPaths.SPRINTS.LIST, { params: { projectId: id } }).catch(() => ({ data: { data: [] } })),
      ]);
      setProject(projRes.data?.data?.project || projRes.data?.data || null);
      setTasks(projRes.data?.data?.tasks || []);
      setLinkedGoals(projRes.data?.data?.linkedGoals || []);
      setMilestones(milestonesRes.data?.data || []);
      setSprints(sprintsRes.data?.data || []);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to load project workspace'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchHubData();
  }, [fetchHubData]);

  const handleTaskDragStart = (event: DragStartEvent) => {
    const dragged = tasks.find((t) => t._id === event.active.id);
    setActiveDragTask(dragged || null);
  };

  const handleTaskDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragTask(null);
    if (!over) return;

    const taskId = String(active.id);
    const nextStatus = String(over.id) as TaskStatus;
    const current = tasks.find((t) => t._id === taskId);
    if (!current || current.status === nextStatus) return;

    const prevTasks = tasks;
    setTasks((prev) =>
      prev.map((t) =>
        t._id === taskId
          ? {
              ...t,
              status: nextStatus,
              progress: nextStatus === 'Completed' ? 100 : nextStatus === 'Pending' ? 0 : t.progress,
            }
          : t,
      ),
    );
    try {
      await api.put(apiPaths.TASKS.UPDATE_TASK_STATUS.replace(':id', taskId), {
        status: nextStatus,
      });
    } catch (err: unknown) {
      setTasks(prevTasks);
      setError(getApiErrorMessage(err, 'Failed to move task'));
    }
  };

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (q) {
        const assigneeName =
          t.assignedTo && typeof t.assignedTo === 'object' ? t.assignedTo.name || '' : '';
        const matchesQuery =
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          assigneeName.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }
      if (priorityFilter && t.priority !== priorityFilter) return false;
      if (overdueOnly && !(isOverdue(t.dueDate) && t.status !== TASK_STATUS.COMPLETED)) {
        return false;
      }
      if (sprintFilter) {
        const taskSprintId =
          t.sprintId && typeof t.sprintId === 'object' ? t.sprintId._id : t.sprintId || '';
        if (sprintFilter === '__backlog__') {
          if (taskSprintId) return false;
        } else if (String(taskSprintId) !== sprintFilter) {
          return false;
        }
      }
      return true;
    });

    return list.sort((a, b) => {
      if (taskSort === 'priority') {
        const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
        return (
          (order[a.priority as keyof typeof order] ?? 4) -
          (order[b.priority as keyof typeof order] ?? 4)
        );
      }
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  }, [tasks, taskSearch, priorityFilter, overdueOnly, sprintFilter, taskSort]);

  if (loading) {
    return (
      <PageShell title="Project Hub">
        <LoadingSpinner size="lg" message="Loading project workspace..." />
      </PageShell>
    );
  }

  if (error || !project) {
    return (
      <PageShell title="Project Hub">
        <div className="card text-center py-12 space-y-3">
          <p className="text-sm text-rose-600 font-semibold">{error || 'Project not found'}</p>
          <Link to="/projects" className="btn-secondary text-xs inline-flex">
            Back to Projects
          </Link>
        </div>
      </PageShell>
    );
  }

  const ownerName =
    typeof project.ownerId === 'object' ? project.ownerId?.name : 'Assigned Owner';
  const teamName =
    project.teamId && typeof project.teamId === 'object' ? project.teamId.name : null;

  return (
    <PageShell
      title={project.name}
      subtitle={project.description || undefined}
      actions={
        <>
          <Link
            to={`/tasks?projectId=${project._id}&view=kanban`}
            className="btn-secondary text-xs"
          >
            <FolderKanban className="w-3.5 h-3.5" /> Board View
          </Link>
          <Link
            to={`/projects/${project._id}/sprints`}
            className="btn-secondary text-xs"
          >
            <Zap className="w-3.5 h-3.5" /> Sprints & Backlog
          </Link>
          <Link
            to={`/projects/${project._id}/gantt`}
            className="btn-secondary text-xs"
          >
            <GanttChart className="w-3.5 h-3.5" /> Gantt Timeline
          </Link>
          {canManageProject && (
            <button
              type="button"
              onClick={() => setShowEditProject(true)}
              className="btn-secondary text-xs"
            >
              <Edit2 className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          {canCreateTask && (
            <button
              type="button"
              onClick={() => setShowCreateTask(true)}
              className="btn-primary text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {/* Navigation Tabs */}
        <NavTabs<HubTab>
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'tasks', label: 'Project Tasks', icon: ClipboardList, badge: tasks.length },
            { id: 'milestones', label: 'Milestones', icon: Flag, badge: milestones.length },
            { id: 'sprints', label: 'Sprints', icon: Zap, badge: sprints.length },
            { id: 'overview', label: 'Charter & Metadata', icon: Layers },
          ]}
        />

        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <FilterToolbar
              searchValue={taskSearch}
              onSearchChange={setTaskSearch}
              searchPlaceholder="Search tasks in this project..."
              filters={[
                ...(sprints.length > 0
                  ? [
                      {
                        id: 'sprintFilter',
                        label: 'Sprint',
                        value: sprintFilter,
                        onChange: setSprintFilter,
                        options: [
                          { value: '', label: 'All Sprints & Backlog' },
                          { value: '__backlog__', label: 'Backlog (No Sprint)' },
                          ...sprints.map((s) => ({ value: s._id, label: `${s.name} (${s.status})` })),
                        ],
                      },
                    ]
                  : []),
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
                value: taskSort,
                onChange: (val) => setTaskSort(val as typeof taskSort),
                options: [
                  { value: 'dueDate', label: 'Sort: Due Date' },
                  { value: 'priority', label: 'Sort: Priority' },
                ],
              }}
              resultLabel={`${filteredTasks.length} of ${tasks.length} tasks`}
            />

            {filteredTasks.length === 0 ? (
              <div className="card py-12 text-center text-xs text-slate-500">
                {tasks.length === 0
                  ? 'No tasks in this project yet. Click "Add Task" to create deliverables.'
                  : 'No tasks match your current project filters.'}
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                onDragStart={handleTaskDragStart}
                onDragEnd={handleTaskDragEnd}
              >
                <TaskBoard
                  tasks={filteredTasks}
                  onTaskClick={(taskId) => navigate(`/tasks/${taskId}`)}
                />
                <DragOverlay>
                  {activeDragTask ? (
                    <div className="rotate-2 opacity-90">
                      <TaskCard task={activeDragTask} />
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </div>
        )}

        {activeTab === 'milestones' && (
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Project Milestones</h3>
              {canManageProject && (
                <button
                  type="button"
                  onClick={() => setMilestoneModal({ isOpen: true, milestone: null })}
                  className="btn-primary text-xs flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Milestone
                </button>
              )}
            </div>
            {milestones.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No milestones defined yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {milestones.map((m) => (
                  <div
                    key={m._id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-800">{m.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Target {new Date(m.targetDate).toLocaleDateString()}
                        </div>
                      </div>
                      {canManageProject && (
                        <button
                          type="button"
                          onClick={() => setMilestoneModal({ isOpen: true, milestone: m })}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>{m.status}</span>
                      <span className="font-bold tabular-nums">{m.progress ?? 0}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${m.progress ?? 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'sprints' && (
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Project Sprints</h3>
              {canManageProject && (
                <button
                  type="button"
                  onClick={() => setSprintModal({ isOpen: true, sprint: null })}
                  className="btn-primary text-xs flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Create Sprint
                </button>
              )}
            </div>
            {sprints.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No sprints scheduled yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sprints.map((s) => (
                  <div
                    key={s._id}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-800">{s.name}</span>
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-primary-light text-primary border border-primary/20">
                          {s.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {new Date(s.startDate).toLocaleDateString()} →{' '}
                        {new Date(s.endDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <Link
                        to={`/sprints/${s._id}/board`}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Open Sprint Board
                      </Link>
                      {canManageProject && (
                        <button
                          type="button"
                          onClick={() => setSprintModal({ isOpen: true, sprint: s })}
                          className="text-xs text-slate-500 hover:text-slate-800"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="space-y-4">
            <div className="card grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="font-bold text-slate-500 uppercase tracking-wider">Project Lead</div>
                <div className="text-sm font-semibold text-slate-800">{ownerName}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <UsersRound className="w-3.5 h-3.5" /> Assigned Team
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  {teamName || 'All workspace contributors'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Schedule Window
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  {project.startDate ? new Date(project.startDate).toLocaleDateString() : 'Not set'} →{' '}
                  {project.targetDate ? new Date(project.targetDate).toLocaleDateString() : 'No target'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="font-bold text-slate-500 uppercase tracking-wider">Status</div>
                <div className="text-sm font-semibold text-slate-800">{project.status}</div>
              </div>
            </div>

            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-primary" />
                  Linked Strategic Goals ({linkedGoals.length})
                </h3>
                <Link to="/goals" className="text-xs font-semibold text-primary hover:underline">
                  Manage Goals
                </Link>
              </div>
              {linkedGoals.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  No OKR goals linked to this project yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {linkedGoals.map((goal) => (
                    <Link
                      key={goal._id}
                      to={`/goals/${goal._id}`}
                      className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/70 hover:bg-white hover:border-primary/40 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{goal.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{goal.status}</div>
                      </div>
                      <span className="text-xs font-extrabold text-primary tabular-nums shrink-0">
                        {goal.progressPercent ?? 0}%
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ProjectFormModal
        mode="edit"
        isOpen={showEditProject}
        onClose={() => setShowEditProject(false)}
        projectId={project._id}
        onSaved={fetchHubData}
      />

      <CreateTask
        isOpen={showCreateTask}
        onClose={() => setShowCreateTask(false)}
        defaultProjectId={project._id}
        defaultSprintId={
          sprintFilter && sprintFilter !== '__backlog__' ? sprintFilter : ''
        }
        onCreated={fetchHubData}
      />

      <MilestoneModal
        isOpen={milestoneModal.isOpen}
        onClose={() => setMilestoneModal({ isOpen: false, milestone: null })}
        onSuccess={fetchHubData}
        projectId={project._id}
        milestone={milestoneModal.milestone}
        availableTasks={tasks}
      />

      <SprintModal
        isOpen={sprintModal.isOpen}
        onClose={() => setSprintModal({ isOpen: false, sprint: null })}
        onSuccess={fetchHubData}
        projectId={project._id}
        sprint={sprintModal.sprint}
        existingSprintsCount={sprints.length}
      />
    </PageShell>
  );
}
