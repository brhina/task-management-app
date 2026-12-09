import { useState, useEffect, useContext, type FormEvent } from 'react';
import Modal from '../common/Modal';
import LoadingSpinner from '../common/LoadingSpinner';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import type { ProjectStatus, Task, User } from '../../types';

const STATUS_OPTIONS: ProjectStatus[] = ['Planned', 'Active', 'Paused', 'Completed', 'Archived'];

interface TeamOption {
  _id: string;
  name: string;
}

export interface ProjectFormModalProps {
  mode: 'create' | 'edit';
  isOpen: boolean;
  onClose: () => void;
  projectId?: string | null;
  onSaved?: () => void;
}

export default function ProjectFormModal({
  mode,
  isOpen,
  onClose,
  projectId,
  onSaved,
}: ProjectFormModalProps) {
  const { user, isAdmin } = useContext(UserContext);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [teamId, setTeamId] = useState('');

  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<User[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);

  const isEdit = mode === 'edit';
  const canSubmit = isAdmin;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    Promise.all([
      api.get(apiPaths.USERS.GET_ALL_USERS).catch(() => ({ data: { data: [] } })),
      api.get(apiPaths.TEAMS.LIST).catch(() => ({ data: { data: [] } })),
    ]).then(([usersRes, teamsRes]) => {
      setMembers(
        usersRes.data?.users || usersRes.data?.data?.users || usersRes.data?.data || [],
      );
      setTeams(teamsRes.data?.data || []);
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (isEdit && projectId) {
      setLoading(true);
      api
        .get(apiPaths.PROJECTS.GET_BY_ID.replace(':id', projectId))
        .then((res) => {
          const p = res.data.data?.project || res.data.data;
          setName(p.name || '');
          setDescription(p.description || '');
          setStatus(p.status || 'Active');
          setStartDate(p.startDate ? String(p.startDate).slice(0, 10) : '');
          setTargetDate(p.targetDate ? String(p.targetDate).slice(0, 10) : '');
          setOwnerId(typeof p.ownerId === 'object' ? p.ownerId?._id || '' : p.ownerId || '');
          setTeamId(typeof p.teamId === 'object' ? p.teamId?._id || '' : p.teamId || '');
          setTasks(res.data.data?.tasks || []);
        })
        .catch(() => setError('Failed to load project'))
        .finally(() => setLoading(false));
    } else {
      setName('');
      setDescription('');
      setStatus('Active');
      setStartDate('');
      setTargetDate('');
      setOwnerId(user?._id || '');
      setTeamId('');
      setTasks([]);
    }
  }, [isOpen, isEdit, projectId, user?._id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Project name is required');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        status,
        startDate: startDate || undefined,
        targetDate: targetDate || undefined,
        ownerId: ownerId || undefined,
        teamId: teamId || null,
      };
      if (isEdit && projectId) {
        await api.put(apiPaths.PROJECTS.UPDATE.replace(':id', projectId), payload);
      } else {
        await api.post(apiPaths.PROJECTS.CREATE, payload);
      }
      onSaved?.();
      onClose();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || `Failed to ${isEdit ? 'update' : 'create'} project`);
    } finally {
      setSaving(false);
    }
  };

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'Completed' && t.dueDate && new Date(t.dueDate) < new Date(),
  ).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Project' : 'Create Project'}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="project-modal-form"
            disabled={saving || loading || !canSubmit}
            className="btn-primary disabled:opacity-50"
          >
            {saving
              ? isEdit
                ? 'Saving...'
                : 'Creating...'
              : isEdit
              ? 'Save Changes'
              : 'Create Project'}
          </button>
        </>
      }
    >
      {loading ? (
        <LoadingSpinner size="md" message="Loading project..." />
      ) : (
        <form id="project-modal-form" onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="alert-error">{error}</div>}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                Project Name *
              </label>
              <input
                className="input-field w-full"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Q3 Platform Launch"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                Status
              </label>
              <select
                className="input-field w-full"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
              Description
            </label>
            <textarea
              className="input-field w-full"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Project objectives, deliverables, and scope..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                Project Owner / Lead
              </label>
              <select
                className="input-field w-full"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                <option value="">Default (Current user)</option>
                {members.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name} ({m.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                Assigned Team
              </label>
              <select
                className="input-field w-full"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                Start Date
              </label>
              <input
                type="date"
                className="input-field w-full"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                Target Date
              </label>
              <input
                type="date"
                className="input-field w-full"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>

          {isEdit && totalTasks > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600 font-semibold">
                <span>Task Metrics</span>
                <span className="text-slate-800 font-bold">
                  {completedTasks} / {totalTasks} Tasks Completed
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.round((completedTasks / totalTasks) * 100)}%` }}
                />
              </div>
              {overdueTasks > 0 && (
                <div className="text-[11px] text-rose-600 font-medium">
                  {overdueTasks} task{overdueTasks > 1 ? 's are' : ' is'} overdue
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}
