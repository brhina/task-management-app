import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  Bell,
  Play,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Zap,
  AlertTriangle,
  Power,
} from 'lucide-react';
import api from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import ConfirmModal from '../common/ConfirmModal';
import Modal from '../common/Modal';

interface AutomationRule {
  _id: string;
  name: string;
  enabled: boolean;
  trigger: 'task_created' | 'task_completed' | 'task_status_changed' | 'daily_summary';
  conditions?: {
    priority?: string;
    status?: string;
    tagIncludes?: string;
  };
  actions: Array<{
    type: string;
    message?: string;
    priority?: string;
    tag?: string;
    title?: string;
  }>;
}

const TRIGGER_LABELS: Record<AutomationRule['trigger'], string> = {
  task_created: 'When a task is created',
  task_completed: 'When a task is completed',
  task_status_changed: 'When task status changes',
  daily_summary: 'On daily summary job',
};

const ACTION_LABELS: Record<string, string> = {
  notify: 'Send notification',
  set_priority: 'Set priority',
  add_tag: 'Add tag',
  create_dependent_task: 'Create follow-up task',
};

export default function AutomationRulesPanel({
  canManage,
  onStatusMessage,
}: {
  canManage: boolean;
  onStatusMessage?: (msg: string) => void;
}) {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningDaily, setRunningDaily] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationRule['trigger']>('task_created');
  const [condPriority, setCondPriority] = useState('');
  const [condTag, setCondTag] = useState('');
  const [actionType, setActionType] = useState<
    'notify' | 'set_priority' | 'add_tag' | 'create_dependent_task'
  >('notify');
  const [actionMessage, setActionMessage] = useState('Attention needed on "{{title}}"');
  const [actionPriority, setActionPriority] = useState('High');
  const [actionTag, setActionTag] = useState('urgent');
  const [actionTitle, setActionTitle] = useState('QA Review: {{title}}');

  const [deleteTarget, setDeleteTarget] = useState<AutomationRule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRules = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(apiPaths.AUTOMATION.LIST_RULES);
      setRules(res.data?.data || []);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Unable to load automation rules');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canManage) {
      setRules([]);
      setError('');
      setLoading(false);
      return;
    }
    void fetchRules();
  }, [canManage, fetchRules]);

  const handleToggleRule = async (rule: AutomationRule) => {
    try {
      await api.put(apiPaths.AUTOMATION.UPDATE_RULE.replace(':id', rule._id), {
        enabled: !rule.enabled,
      });
      await fetchRules();
      onStatusMessage?.(`Rule "${rule.name}" ${!rule.enabled ? 'enabled' : 'paused'}`);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Failed to toggle rule');
    }
  };

  const handleCreateRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Rule name is required');
      return;
    }

    const conditions: Record<string, string> = {};
    if (condPriority) conditions.priority = condPriority;
    if (condTag.trim()) conditions.tagIncludes = condTag.trim();

    const action: Record<string, string> = { type: actionType };
    if (actionType === 'notify') action.message = actionMessage.trim() || 'Rule triggered on "{{title}}"';
    if (actionType === 'set_priority') action.priority = actionPriority;
    if (actionType === 'add_tag') action.tag = actionTag.trim() || 'flagged';
    if (actionType === 'create_dependent_task') action.title = actionTitle.trim() || 'Follow-up: {{title}}';

    try {
      setSaving(true);
      setError('');
      await api.post(apiPaths.AUTOMATION.CREATE_RULE, {
        name: name.trim(),
        trigger,
        enabled: true,
        conditions,
        actions: [action],
      });
      setCreateOpen(false);
      setName('');
      setCondPriority('');
      setCondTag('');
      await fetchRules();
      onStatusMessage?.(`Automation rule "${name.trim()}" created`);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Failed to create rule');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRule = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await api.delete(apiPaths.AUTOMATION.DELETE_RULE.replace(':id', deleteTarget._id));
      setDeleteTarget(null);
      await fetchRules();
      onStatusMessage?.(`Rule "${deleteTarget.name}" deleted`);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Failed to delete rule');
    } finally {
      setDeleting(false);
    }
  };

  const handleRunDailySummary = async () => {
    try {
      setRunningDaily(true);
      setError('');
      const res = await api.post(apiPaths.AUTOMATION.DAILY_SUMMARY_JOB);
      onStatusMessage?.(res.data?.message || 'Daily summary automation executed');
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(apiErr.response?.data?.message || 'Failed to run daily summary');
    } finally {
      setRunningDaily(false);
    }
  };

  if (!canManage) {
    return null;
  }

  return (
    <div className="card bg-white border border-gray-200 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-cyan-600" />
            Workspace Automation Rules ({rules.length})
          </h3>
        </div>

        {canManage && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleRunDailySummary}
              disabled={runningDaily}
              className="btn-secondary text-xs flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 text-emerald-600" />
              {runningDaily ? 'Running...' : 'Run Daily Summary'}
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="btn-primary text-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Rule
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-500">Loading automation rules...</div>
      ) : rules.length === 0 ? (
        <div className="py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2">
          <Zap className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-600">No automation rules configured</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {rules.map((rule) => (
            <div
              key={rule._id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-800">{rule.name}</span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                      rule.enabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {rule.enabled ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-700">
                    {TRIGGER_LABELS[rule.trigger]}
                  </span>
                  {rule.conditions?.priority && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                      Priority = {rule.conditions.priority}
                    </span>
                  )}
                  {rule.conditions?.tagIncludes && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                      Tag includes &ldquo;{rule.conditions.tagIncludes}&rdquo;
                    </span>
                  )}
                  <span>→</span>
                  {(rule.actions || []).map((a, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 text-[10px] font-semibold"
                    >
                      {a.type === 'notify' && <Bell className="w-3 h-3" />}
                      {a.type === 'add_tag' && <Tag className="w-3 h-3" />}
                      {ACTION_LABELS[a.type] || a.type}
                      {a.priority ? `: ${a.priority}` : ''}
                      {a.tag ? `: #${a.tag}` : ''}
                    </span>
                  ))}
                </div>
              </div>

              {canManage && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRule(rule)}
                    className="btn-secondary text-xs flex items-center gap-1"
                  >
                    <Power className="w-3.5 h-3.5" />
                    {rule.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rule)}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                    title="Delete rule"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Automation Rule Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Automation Rule"
        maxWidth="sm:max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              form="create-automation-form"
              disabled={saving}
              className="btn-primary disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Create Rule'}
            </button>
          </>
        }
      >
        <form id="create-automation-form" onSubmit={handleCreateRule} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Rule Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Notify lead on Critical tasks"
              className="input-field w-full text-sm"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Trigger
              </label>
              <select
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as AutomationRule['trigger'])}
                className="input-field w-full text-xs"
              >
                <option value="task_created">Task Created</option>
                <option value="task_status_changed">Status Changed</option>
                <option value="task_completed">Task Completed</option>
                <option value="daily_summary">Daily Summary Job</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Priority Condition
              </label>
              <select
                value={condPriority}
                onChange={(e) => setCondPriority(e.target.value)}
                className="input-field w-full text-xs"
              >
                <option value="">Any Priority</option>
                <option value="Critical">Critical only</option>
                <option value="High">High only</option>
                <option value="Medium">Medium only</option>
                <option value="Low">Low only</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Required Tag Filter (Optional)
            </label>
            <input
              type="text"
              value={condTag}
              onChange={(e) => setCondTag(e.target.value)}
              placeholder="e.g. release, blocker"
              className="input-field w-full text-xs"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Action
              </label>
              <select
                value={actionType}
                onChange={(e) =>
                  setActionType(
                    e.target.value as
                      | 'notify'
                      | 'set_priority'
                      | 'add_tag'
                      | 'create_dependent_task',
                  )
                }
                className="input-field w-full text-xs bg-white"
              >
                <option value="notify">Send In-App & Socket Notification</option>
                <option value="set_priority">Update Task Priority</option>
                <option value="add_tag">Attach Tag</option>
                <option value="create_dependent_task">Create Follow-up Task</option>
              </select>
            </div>

            {actionType === 'notify' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Notification Message (supports {'{{title}}'})
                </label>
                <input
                  type="text"
                  value={actionMessage}
                  onChange={(e) => setActionMessage(e.target.value)}
                  className="input-field w-full text-xs bg-white"
                />
              </div>
            )}

            {actionType === 'set_priority' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  New Priority
                </label>
                <select
                  value={actionPriority}
                  onChange={(e) => setActionPriority(e.target.value)}
                  className="input-field w-full text-xs bg-white"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            )}

            {actionType === 'add_tag' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tag to Add
                </label>
                <input
                  type="text"
                  value={actionTag}
                  onChange={(e) => setActionTag(e.target.value)}
                  className="input-field w-full text-xs bg-white"
                />
              </div>
            )}

            {actionType === 'create_dependent_task' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Follow-up Task Title (supports {'{{title}}'})
                </label>
                <input
                  type="text"
                  value={actionTitle}
                  onChange={(e) => setActionTitle(e.target.value)}
                  className="input-field w-full text-xs bg-white"
                />
              </div>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteRule}
        title="Delete Automation Rule"
        message={`Delete "${deleteTarget?.name || 'this rule'}"? This stops future triggers immediately.`}
        confirmText="Delete Rule"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
