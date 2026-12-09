import { useState, useEffect, useContext, useMemo, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { UserContext } from '../../context/UserContext';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import Modal from '../../components/common/Modal';
import TaskFormFields, {
  type ChecklistDraftItem,
  type TeamOption,
} from '../../components/tasks/TaskFormFields';
import type { Goal, Project, Sprint, User, TaskTemplate } from '../../types';

interface CreateTaskProps {
  isOpen: boolean;
  onClose: () => void;
  defaultProjectId?: string;
  defaultDueDate?: string;
  defaultSprintId?: string;
  defaultTeamId?: string;
  prefillTemplate?: TaskTemplate | null;
  onCreated?: () => void;
}

function CreateTask({
  isOpen,
  onClose,
  defaultProjectId = '',
  defaultDueDate = '',
  defaultSprintId = '',
  defaultTeamId = '',
  prefillTemplate = null,
  onCreated,
}: CreateTaskProps) {
  const { isAdmin } = useContext(UserContext);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [dueDate, setDueDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [sprintId, setSprintId] = useState(defaultSprintId);
  const [teamId, setTeamId] = useState(defaultTeamId);
  const [goalIds, setGoalIds] = useState<string[]>([]);
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState('');
  const [impactScore, setImpactScore] = useState(5);
  const [effortHours, setEffortHours] = useState(1);
  const [todoItems, setTodoItems] = useState<ChecklistDraftItem[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const applyTemplateObject = (t: TaskTemplate) => {
    setSelectedTemplateId(t._id);
    setTitle(t.title || '');
    setDescription(t.description || '');
    setPriority(t.priority || 'Medium');
    setTags((t.tags || []).join(', '));
    setCategory(t.category || '');
    setImpactScore(t.impactScore ?? 5);
    setEffortHours(t.effortHours ?? 1);
    setTodoItems((t.checklist || []).map((c) => ({ text: c.text, isCompleted: false })));
  };

  useEffect(() => {
    if (!isOpen) return;

    setTitle('');
    setDescription('');
    setPriority('Medium');
    setDueDate(defaultDueDate);
    setStartDate('');
    setAssignedTo('');
    setProjectId(defaultProjectId);
    setSprintId(defaultSprintId);
    setTeamId(defaultTeamId);
    setGoalIds([]);
    setTags('');
    setCategory('');
    setImpactScore(5);
    setEffortHours(1);
    setTodoItems([]);
    setSelectedTemplateId('');
    setRecurrenceEnabled(false);
    setShowAdvanced(false);
    setError('');

    if (prefillTemplate) {
      applyTemplateObject(prefillTemplate);
    }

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
      api
        .get(apiPaths.TASK_TEMPLATES.LIST)
        .then((r) => setTemplates(r.data?.data || [])),
    ]).catch(() => {});
  }, [isOpen, defaultProjectId, defaultDueDate, defaultSprintId, defaultTeamId, prefillTemplate]);

  const scopedProject = useMemo(
    () => projects.find((p) => p._id === projectId),
    [projects, projectId],
  );

  const applyTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (!templateId) return;
    const t = templates.find((x) => x._id === templateId);
    if (t) applyTemplateObject(t);
  };

  const handleGoalToggle = (goalId: string) => {
    setGoalIds((prev) =>
      prev.includes(goalId) ? prev.filter((id) => id !== goalId) : [...prev, goalId],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Title is required');
    if (!dueDate) return setError('Due date is required');
    if (!projectId) return setError('Please select a project');

    setLoading(true);
    setError('');
    try {
      await api.post(apiPaths.TASKS.CREATE_TASK, {
        title: title.trim(),
        description: description.trim(),
        priority,
        dueDate,
        startDate: startDate || undefined,
        assignedTo: assignedTo || null,
        projectId: projectId || undefined,
        sprintId: sprintId || undefined,
        teamId: teamId || undefined,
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
      onCreated?.();
      onClose();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Failed to create task');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="sm:max-w-3xl"
      title={
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900">Create Task</h2>
        </div>
      }
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="create-task-form"
            disabled={loading || !isAdmin}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? 'Creating...' : 'Create Task'}
          </button>
        </>
      }
    >
      <form id="create-task-form" onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="alert-error">{error}</div>}

        {templates.length > 0 && (
          <div className="p-3 bg-primary-light/60 border border-primary/20 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span>Speed up creation with a reusable template</span>
            </div>
            <select
              value={selectedTemplateId}
              onChange={(e) => applyTemplate(e.target.value)}
              className="text-xs font-semibold bg-white border border-primary/30 text-slate-800 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer w-full sm:w-auto"
            >
              <option value="">Blank Task</option>
              {templates.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} ({t.priority})
                </option>
              ))}
            </select>
          </div>
        )}

        <TaskFormFields
          title={title}
          onTitleChange={setTitle}
          description={description}
          onDescriptionChange={setDescription}
          priority={priority}
          onPriorityChange={setPriority}
          dueDate={dueDate}
          onDueDateChange={setDueDate}
          startDate={startDate}
          onStartDateChange={setStartDate}
          assignedTo={assignedTo}
          onAssignedToChange={setAssignedTo}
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
      </form>
    </Modal>
  );
}

export default CreateTask;
