import { useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Layers,
  Plus,
  Repeat,
  Sliders,
  Tag,
  Target,
  Trash2,
  User as UserIcon,
  UserX,
  UsersRound,
} from 'lucide-react';
import {
  DATE_PRESETS,
  PRIORITY_OPTIONS,
  STATUS_FLOW,
} from '../../constants/taskMeta';
import type { Goal, Project, Sprint, User } from '../../types';

export interface ChecklistDraftItem {
  text: string;
  isCompleted: boolean;
}

export interface TeamOption {
  _id: string;
  name: string;
}

export interface TaskFormFieldsProps {
  isEdit?: boolean;
  title: string;
  onTitleChange: (val: string) => void;
  description: string;
  onDescriptionChange: (val: string) => void;
  priority: string;
  onPriorityChange: (val: string) => void;
  status?: string;
  onStatusChange?: (val: string) => void;
  dueDate: string;
  onDueDateChange: (val: string) => void;
  startDate: string;
  onStartDateChange: (val: string) => void;
  assignedTo: string;
  onAssignedToChange: (val: string) => void;
  projectId: string;
  onProjectIdChange: (val: string) => void;
  sprintId: string;
  onSprintIdChange: (val: string) => void;
  teamId: string;
  onTeamIdChange: (val: string) => void;
  goalIds: string[];
  onToggleGoal: (goalId: string) => void;
  tags: string;
  onTagsChange: (val: string) => void;
  category: string;
  onCategoryChange: (val: string) => void;
  impactScore: number;
  onImpactScoreChange: (val: number) => void;
  effortHours: number;
  onEffortHoursChange: (val: number) => void;
  recurrenceEnabled: boolean;
  onRecurrenceEnabledChange: (val: boolean) => void;
  recurrenceFreq: 'daily' | 'weekly' | 'monthly';
  onRecurrenceFreqChange: (val: 'daily' | 'weekly' | 'monthly') => void;
  todoItems: ChecklistDraftItem[];
  onTodoItemsChange: (items: ChecklistDraftItem[]) => void;
  users: User[];
  projects: Project[];
  sprints?: Sprint[];
  teams?: TeamOption[];
  goals: Goal[];
  scopedProject?: Project;
  showAdvanced: boolean;
  onToggleAdvanced: () => void;
}

export default function TaskFormFields({
  isEdit = false,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  priority,
  onPriorityChange,
  status,
  onStatusChange,
  dueDate,
  onDueDateChange,
  startDate,
  onStartDateChange,
  assignedTo,
  onAssignedToChange,
  projectId,
  onProjectIdChange,
  sprintId,
  onSprintIdChange,
  teamId,
  onTeamIdChange,
  goalIds,
  onToggleGoal,
  tags,
  onTagsChange,
  category,
  onCategoryChange,
  impactScore,
  onImpactScoreChange,
  effortHours,
  onEffortHoursChange,
  recurrenceEnabled,
  onRecurrenceEnabledChange,
  recurrenceFreq,
  onRecurrenceFreqChange,
  todoItems,
  onTodoItemsChange,
  users,
  projects,
  sprints = [],
  teams = [],
  goals,
  scopedProject,
  showAdvanced,
  onToggleAdvanced,
}: TaskFormFieldsProps) {
  const [newChecklistInput, setNewChecklistInput] = useState('');

  const addChecklistItem = () => {
    if (!newChecklistInput.trim()) return;
    onTodoItemsChange([
      ...todoItems,
      { text: newChecklistInput.trim(), isCompleted: false },
    ]);
    setNewChecklistInput('');
  };

  const removeTodoItem = (index: number) => {
    onTodoItemsChange(todoItems.filter((_, i) => i !== index));
  };

  const updateTodoText = (index: number, text: string) => {
    const next = [...todoItems];
    next[index] = { ...next[index], text };
    onTodoItemsChange(next);
  };

  const toggleTodoDone = (index: number) => {
    const next = [...todoItems];
    next[index] = { ...next[index], isCompleted: !next[index].isCompleted };
    onTodoItemsChange(next);
  };

  const projectSprints = projectId
    ? sprints.filter((s) => String(s.projectId) === String(projectId))
    : sprints;

  return (
    <div className="space-y-5">
      {/* Core Fields */}
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Task Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="What needs to be accomplished?"
            className="input-field w-full text-sm font-medium"
            autoFocus={!isEdit}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            rows={3}
            placeholder="Acceptance criteria, context, or technical notes..."
            className="input-field w-full text-sm"
          />
        </div>
      </div>

      {/* Priority + Optional Status */}
      <div className={`grid gap-4 ${isEdit ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Priority
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRIORITY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPriorityChange(opt.value)}
                className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
                  priority === opt.value
                    ? `${opt.color} ring-2 ring-primary/20 shadow-sm`
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {priority === opt.value && <Check className="w-3 h-3" />}
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {isEdit && onStatusChange && (
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
              Status
            </label>
            <select
              value={status || 'Pending'}
              onChange={(e) => onStatusChange(e.target.value)}
              className="input-field w-full text-sm"
            >
              {STATUS_FLOW.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Due Date + Presets */}
      <div>
        <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
          Due Date & Time *
        </label>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="datetime-local"
              value={dueDate}
              onChange={(e) => onDueDateChange(e.target.value)}
              className="input-field w-full pl-9 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onDueDateChange(p.getValue())}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-primary-light hover:border-primary/30 hover:text-primary text-[11px] font-semibold text-slate-600 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Project, Sprint, Assignee, Team */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Project *
          </label>
          <select
            value={projectId}
            onChange={(e) => {
              onProjectIdChange(e.target.value);
              onSprintIdChange('');
            }}
            className="input-field w-full text-sm"
          >
            <option value="">Select a project...</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.status})
              </option>
            ))}
          </select>
          {scopedProject && (
            <p className="text-[11px] text-slate-500 mt-1">
              Status: {scopedProject.status}
              {scopedProject.targetDate
                ? ` • Target ${new Date(scopedProject.targetDate).toLocaleDateString()}`
                : ''}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Sprint (Optional)
          </label>
          <select
            value={sprintId}
            onChange={(e) => onSprintIdChange(e.target.value)}
            disabled={!projectId || projectSprints.length === 0}
            className="input-field w-full text-sm disabled:opacity-60"
          >
            <option value="">
              {!projectId
                ? 'Select a project first'
                : projectSprints.length === 0
                ? 'No sprints in project (Backlog)'
                : 'Backlog (No sprint)'}
            </option>
            {projectSprints.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Assignee
          </label>
          <div className="relative">
            {assignedTo ? (
              <UserIcon className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <UserX className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <select
              value={assignedTo}
              onChange={(e) => onAssignedToChange(e.target.value)}
              className="input-field w-full pl-9 text-sm"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">
            Team (Optional)
          </label>
          <div className="relative">
            <UsersRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={teamId}
              onChange={(e) => onTeamIdChange(e.target.value)}
              className="input-field w-full pl-9 text-sm"
            >
              <option value="">No specific team</option>
              {teams.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Checklist */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Action Checklist ({todoItems.filter((t) => t.isCompleted).length}/{todoItems.length})
          </label>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newChecklistInput}
            onChange={(e) => setNewChecklistInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addChecklistItem();
              }
            }}
            placeholder="Add checklist step and press Enter..."
            className="input-field flex-1 text-xs bg-white"
          />
          <button
            type="button"
            onClick={addChecklistItem}
            className="btn-secondary text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {todoItems.length > 0 && (
          <div className="space-y-1.5">
            {todoItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                <input
                  type="checkbox"
                  checked={item.isCompleted}
                  onChange={() => toggleTodoDone(idx)}
                  className="h-3.5 w-3.5 text-primary focus:ring-primary/30 rounded border-slate-300"
                />
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => updateTodoText(idx, e.target.value)}
                  className={`flex-1 text-xs bg-transparent focus:outline-none ${
                    item.isCompleted ? 'line-through text-slate-400' : 'text-slate-700'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => removeTodoItem(idx)}
                  className="text-slate-400 hover:text-rose-500 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expandable Planning & Metadata */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={onToggleAdvanced}
          className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-bold text-slate-700 transition-colors"
        >
          <span className="flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-primary" />
            Planning, Recurrence, OKRs & Estimation
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              showAdvanced ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showAdvanced && (
          <div className="p-4 space-y-4 bg-white border-t border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Start Date
                </label>
                <input
                  type="datetime-local"
                  value={startDate}
                  onChange={(e) => onStartDateChange(e.target.value)}
                  className="input-field w-full text-xs"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase mb-1">
                  <Tag className="w-3 h-3" /> Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => onTagsChange(e.target.value)}
                  placeholder="frontend, q3, bug"
                  className="input-field w-full text-xs"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase mb-1">
                  <Layers className="w-3 h-3" /> Category
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => onCategoryChange(e.target.value)}
                  placeholder="Engineering, Ops, Design"
                  className="input-field w-full text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Impact Score: <span className="text-primary">{impactScore}/10</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={impactScore}
                  onChange={(e) => onImpactScoreChange(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Estimated Effort (Hours)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={effortHours}
                  onChange={(e) => onEffortHoursChange(Math.max(0, Number(e.target.value)))}
                  className="input-field w-full text-xs"
                />
              </div>
            </div>

            {/* Recurrence */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recurrenceEnabled}
                  onChange={(e) => onRecurrenceEnabledChange(e.target.checked)}
                  className="h-4 w-4 text-primary focus:ring-primary/30 rounded border-slate-300"
                />
                <Repeat className="w-3.5 h-3.5 text-primary" />
                Recurring Task
              </label>
              {recurrenceEnabled && (
                <select
                  value={recurrenceFreq}
                  onChange={(e) =>
                    onRecurrenceFreqChange(e.target.value as 'daily' | 'weekly' | 'monthly')
                  }
                  className="input-field text-xs py-1 w-full sm:w-auto"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              )}
            </div>

            {/* Strategic OKR Goals */}
            {goals.length > 0 && (
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase mb-2">
                  <Target className="w-3.5 h-3.5 text-primary" /> Link Strategic Goals (OKRs)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {goals.map((g) => (
                    <label
                      key={g._id}
                      className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition-all ${
                        goalIds.includes(g._id)
                          ? 'bg-primary-light/70 border-primary/35 text-slate-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={goalIds.includes(g._id)}
                        onChange={() => onToggleGoal(g._id)}
                        className="h-3.5 w-3.5 text-primary focus:ring-primary/30 rounded border-slate-300"
                      />
                      <span className="text-xs truncate">{g.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
