import { useState, useEffect, useContext, useMemo, type FormEvent } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { UserContext } from '../../context/UserContext';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import PageShell from '../../components/common/PageShell';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ConfirmModal from '../../components/common/ConfirmModal';
import TaskFormFields, {
  type ChecklistDraftItem,
  type TeamOption,
} from '../../components/tasks/TaskFormFields';
import { TASK_STATUS } from '../../constants/taskStatus';
import type { Goal, Project, Sprint, User, Task } from '../../types';

function EditTask() {
  useContext(UserContext);
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    type: 'assignee' | 'priority';
    message: string;
  } | null>(null);
  const [pendingChange, setPendingChange] = useState<(() => void) | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [status, setStatus] = useState<string>(TASK_STATUS.PENDING);
  const [dueDate, setDueDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [projectId, setProjectId] = useState('');
  const [sprintId, setSprintId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [goalIds, setGoalIds] = useState<string[]>([]);
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState('');
  const [impactScore, setImpactScore] = useState(5);
  const [effortHours, setEffortHours] = useState(1);
  const [todoItems, setTodoItems] = useState<ChecklistDraftItem[]>([]);
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const [originalAssignedTo, setOriginalAssignedTo] = useState('');
  const [originalPriority, setOriginalPriority] = useState('Medium');

  const scopedProject = useMemo(
    () => projects.find((p) => p._id === projectId),
    [projects, projectId],
  );

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      api
        .get(apiPaths.USERS.GET_ALL_USERS)
        .then((r) => setUsers(r.data?.users || r.data?.data?.users || r.data || [])),
      api
        .get(apiPaths.PROJECTS.LIST)
        .then((r) => setProjects(r.data?.data?.projects || [])),
      api
        .get(apiPaths.SPRINTS.LIST)
        .then((r) => setSprints(r.data?.data || [])),
      api
        .get(apiPaths.TEAMS.LIST)
        .then((r) => setTeams(r.data?.data || [])),
      api
        .get(apiPaths.GOALS.LIST)
        .then((r) => setGoals(r.data?.data?.goals || [])),
      api.get(apiPaths.TASKS.GET_TASK_BY_ID.replace(':id', id)).then((r) => {
        const task: Task = r.data.data;
        if (task.parentTaskId) {
          const parentId =
            typeof task.parentTaskId === 'object'
              ? task.parentTaskId._id || ''
              : task.parentTaskId;
          if (parentId && parentId !== id) {
            navigate(`/tasks/${parentId}?subtaskId=${task._id}`, { replace: true });
            return;
          }
        }
        setTitle(task.title);
        setDescription(task.description || '');
        setPriority(task.priority);
        setStatus(task.status);
        setDueDate(task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 16) : '');
        setStartDate(
          task.startDate ? new Date(task.startDate).toISOString().slice(0, 16) : '',
        );
        setRecurrenceEnabled(Boolean(task.recurrence));
        if (task.recurrence?.frequency) setRecurrenceFreq(task.recurrence.frequency);
        const assigneeId =
          typeof task.assignedTo === 'string'
            ? task.assignedTo
            : task.assignedTo?._id || '';
        setAssignedTo(assigneeId);
        setOriginalAssignedTo(assigneeId);
        setOriginalPriority(task.priority);
        const projId =
          typeof task.projectId === 'string'
            ? task.projectId
            : task.projectId?._id || '';
        setProjectId(projId);
        const sId =
          typeof task.sprintId === 'string'
            ? task.sprintId
            : (task.sprintId as { _id?: string } | undefined)?._id || '';
        setSprintId(sId);
        const tId =
          typeof task.teamId === 'string'
            ? task.teamId
            : task.teamId?._id || '';
        setTeamId(tId);
        setGoalIds(
          (task.goalIds || []).map((g) =>
            typeof g === 'string' ? g : (g as { _id?: string })._id || '',
          ).filter(Boolean),
        );
        setTags(task.tags?.join(', ') || '');
        setCategory(task.category || '');
        setImpactScore(task.impactScore ?? 5);
        setEffortHours(task.effortHours ?? 1);
        setTodoItems(task.todoCheckList || []);
      }),
    ])
      .catch((err: unknown) => {
        const apiErr = err as { response?: { data?: { message?: string } } };
        setError(apiErr.response?.data?.message || 'Failed to load task');
      })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const handleGoalToggle = (goalId: string) => {
    setGoalIds((prev) =>
      prev.includes(goalId) ? prev.filter((gid) => gid !== goalId) : [...prev, goalId],
    );
  };

  const handleAssigneeChange = (newAssignee: string) => {
    if (originalAssignedTo && newAssignee !== originalAssignedTo) {
      setConfirmDialog({
        type: 'assignee',
        message: 'Are you sure you want to reassign this task to a different member?',
      });
      setPendingChange(() => () => setAssignedTo(newAssignee));
    } else {
      setAssignedTo(newAssignee);
    }
  };

  const handlePriorityChange = (newPriority: string) => {
    if (newPriority !== originalPriority) {
      setConfirmDialog({
        type: 'priority',
        message: `Are you sure you want to change task priority from ${originalPriority} to ${newPriority}?`,
      });
      setPendingChange(() => () => setPriority(newPriority));
    } else {
      setPriority(newPriority);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Title is required');
    if (!dueDate) return setError('Due date is required');
    if (!projectId) return setError('Please select a project');

    setSubmitting(true);
    setError('');
    try {
      await api.put(apiPaths.TASKS.UPDATE_TASK.replace(':id', id || ''), {
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        dueDate,
        startDate: startDate || null,
        assignedTo: assignedTo || null,
        projectId: projectId || undefined,
        sprintId: sprintId || null,
        teamId: teamId || null,
        goalIds: goalIds.length > 0 ? goalIds : undefined,
        tags: tags
          ? tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
        category: category.trim() || undefined,
        impactScore,
        effortHours,
        todoCheckList: todoItems.filter((item) => item.text.trim()),
        recurrence: recurrenceEnabled
          ? {
              frequency: recurrenceFreq,
              interval: 1,
              nextRunAt: new Date(dueDate).toISOString(),
            }
          : null,
      });
      navigate(`/tasks/${id}`);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Failed to update task');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageShell title="Edit Task">
        <LoadingSpinner size="lg" message="Loading task details..." />
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Edit Task"
      actions={
        <Link to={`/tasks/${id}`} className="btn-secondary text-xs">
          Back to Task
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="max-w-4xl space-y-5 card">
        {error && <div className="alert-error">{error}</div>}

        <TaskFormFields
          isEdit
          title={title}
          onTitleChange={setTitle}
          description={description}
          onDescriptionChange={setDescription}
          priority={priority}
          onPriorityChange={handlePriorityChange}
          status={status}
          onStatusChange={setStatus}
          dueDate={dueDate}
          onDueDateChange={setDueDate}
          startDate={startDate}
          onStartDateChange={setStartDate}
          assignedTo={assignedTo}
          onAssignedToChange={handleAssigneeChange}
          projectId={projectId}
          onProjectIdChange={setProjectId}
          sprintId={sprintId}
          onSprintIdChange={setSprintId}
          teamId={teamId}
          onTeamIdChange={setTeamId}
          goalIds={goalIds}
          onToggleGoal={handleGoalToggle}
          tags={tags}
          onTagsChange={setTags}
          category={category}
          onCategoryChange={setCategory}
          impactScore={impactScore}
          onImpactScoreChange={setImpactScore}
          effortHours={effortHours}
          onEffortHoursChange={setEffortHours}
          recurrenceEnabled={recurrenceEnabled}
          onRecurrenceEnabledChange={setRecurrenceEnabled}
          recurrenceFreq={recurrenceFreq}
          onRecurrenceFreqChange={setRecurrenceFreq}
          todoItems={todoItems}
          onTodoItemsChange={setTodoItems}
          users={users}
          projects={projects}
          sprints={sprints}
          teams={teams}
          goals={goals}
          scopedProject={scopedProject}
          showAdvanced={showAdvanced}
          onToggleAdvanced={() => setShowAdvanced((s) => !s)}
        />

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
          <Link to={`/tasks/${id}`} className="btn-secondary justify-center">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary justify-center disabled:opacity-50"
          >
            {submitting ? 'Updating...' : 'Update Task'}
          </button>
        </div>
      </form>

      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        onClose={() => {
          setConfirmDialog(null);
          setPendingChange(null);
        }}
        onConfirm={() => {
          pendingChange?.();
          setConfirmDialog(null);
          setPendingChange(null);
        }}
        title={confirmDialog?.type === 'assignee' ? 'Confirm Reassignment' : 'Confirm Priority Change'}
        message={confirmDialog?.message}
        confirmText="Confirm Change"
        variant="warning"
      />
    </PageShell>
  );
}

export default EditTask;
