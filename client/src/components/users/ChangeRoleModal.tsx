import { useState, useEffect } from 'react';
import { Shield, CheckCircle2, AlertCircle, UserCheck } from 'lucide-react';
import Modal from '../common/Modal';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import type { UserRole } from '../../types';

export interface MemberForRoleChange {
  _id: string;
  name: string;
  email: string;
  role: string;
}

interface ChangeRoleModalProps {
  isOpen: boolean;
  member: MemberForRoleChange | null;
  onClose: () => void;
  onSuccess: () => void;
}

const ROLE_OPTIONS: Array<{
  role: UserRole;
  title: string;
  description: string;
  capabilities: string[];
}> = [
  {
    role: 'Admin',
    title: 'Admin',
    description:
      'Full project management control across projects, tasks, teams, OKRs, automations, WorkOS, Reports, and member accounts.',
    capabilities: [
      'Create & manage projects, sprints, goals & templates',
      'Create, assign & bulk-update all tasks',
      'View executive Reports & Excel exports',
      'Manage users, teams & automation rules',
    ],
  },
  {
    role: 'Member',
    title: 'Member',
    description:
      'Focused execution role for assigned tasks, project collaboration, focus schedule, time tracking, and personal analytics.',
    capabilities: [
      'View assigned projects & execute assigned tasks',
      'Update task status, checklists, comments & attachments',
      'Use personal Focus & Schedule and log time entries',
      'Inspect personal performance & notification preferences',
    ],
  },
];

export default function ChangeRoleModal({
  isOpen,
  member,
  onClose,
  onSuccess,
}: ChangeRoleModalProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('Member');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && member) {
      setSelectedRole(member.role === 'Admin' ? 'Admin' : 'Member');
      setError('');
    }
  }, [isOpen, member]);

  if (!isOpen || !member) return null;

  const handleSave = async () => {
    try {
      setSaving(true);
      setError('');
      await api.put(apiPaths.USERS.UPDATE_ROLE.replace(':id', member._id), {
        role: selectedRole,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to update member role'));
    } finally {
      setSaving(false);
    }
  };

  const selectedSpec =
    ROLE_OPTIONS.find((r) => r.role === selectedRole) || ROLE_OPTIONS[1];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Change Role — ${member.name}`}
      maxWidth="sm:max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <div className="text-sm font-bold text-slate-800">{member.name}</div>
            <div className="text-xs text-slate-500">{member.email}</div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              member.role === 'Admin'
                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                : 'bg-sky-50 text-sky-700 border border-sky-200'
            }`}
          >
            Current: {member.role}
          </span>
        </div>

        {error && (
          <div className="alert-error text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
            Select Role
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ROLE_OPTIONS.map((opt) => {
              const active = selectedRole === opt.role;
              return (
                <button
                  key={opt.role}
                  type="button"
                  onClick={() => setSelectedRole(opt.role)}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    active
                      ? 'bg-primary/5 border-primary ring-2 ring-primary/20'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      {opt.role === 'Admin' ? (
                        <Shield className="w-4 h-4 text-purple-600" />
                      ) : (
                        <UserCheck className="w-4 h-4 text-sky-600" />
                      )}
                      {opt.title}
                    </span>
                    {active && <CheckCircle2 className="w-4 h-4 text-primary" />}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
            Included Access ({selectedSpec.title})
          </div>
          <ul className="space-y-1.5">
            {selectedSpec.capabilities.map((cap) => (
              <li key={cap} className="text-xs text-slate-700 flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="btn-primary text-xs"
          >
            {saving ? 'Updating...' : 'Save Role'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
