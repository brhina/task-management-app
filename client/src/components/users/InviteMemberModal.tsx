import { Mail, UserPlus, CheckCircle2, Copy, Link2, Lock, User as UserIcon } from 'lucide-react';
import Modal from '../common/Modal';
import type { UserRole } from '../../types';

export interface InviteModalState {
  isOpen: boolean;
  mode: 'create' | 'invite';
  name: string;
  email: string;
  password: string;
  role: UserRole;
  weeklyCapacityHours: number;
  loading: boolean;
  error: string;
  inviteUrl: string | null;
  copied: boolean;
}

interface InviteMemberModalProps {
  state: InviteModalState;
  onClose: () => void;
  onChangeMode: (mode: 'create' | 'invite') => void;
  onChangeField: <K extends keyof InviteModalState>(
    field: K,
    value: InviteModalState[K],
  ) => void;
  onCreateUser: () => void;
  onGenerateInvite: () => void;
  onCopyLink: () => void;
}

export default function InviteMemberModal({
  state,
  onClose,
  onChangeMode,
  onChangeField,
  onCreateUser,
  onGenerateInvite,
  onCopyLink,
}: InviteMemberModalProps) {
  return (
    <Modal
      isOpen={state.isOpen}
      onClose={onClose}
      title={state.mode === 'create' ? 'Create Member Account' : 'Generate Invite Link'}
      maxWidth="sm:max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onChangeMode('create')}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              state.mode === 'create'
                ? 'bg-white text-primary shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add User Directly
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('invite')}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              state.mode === 'invite'
                ? 'bg-white text-primary shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Invite Link
          </button>
        </div>

        {state.error && <div className="alert-error text-xs">{state.error}</div>}

        {state.mode === 'create' ? (
          <>
            <div>
              <label className="field-label mb-1">Full Name</label>
              <div className="input-icon-wrapper">
                <UserIcon className="input-icon w-4 h-4" />
                <input
                  type="text"
                  value={state.name}
                  onChange={(e) => onChangeField('name', e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="input-field w-full"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label className="field-label mb-1">Email Address</label>
              <div className="input-icon-wrapper">
                <Mail className="input-icon w-4 h-4" />
                <input
                  type="email"
                  value={state.email}
                  onChange={(e) => onChangeField('email', e.target.value)}
                  placeholder="alex@company.com"
                  className="input-field w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="field-label mb-1">Password</label>
                <div className="input-icon-wrapper">
                  <Lock className="input-icon w-4 h-4" />
                  <input
                    type="password"
                    value={state.password}
                    onChange={(e) => onChangeField('password', e.target.value)}
                    placeholder="Min 6 characters"
                    className="input-field w-full"
                  />
                </div>
              </div>

              <div>
                <label className="field-label mb-1">Weekly Capacity (hrs)</label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={state.weeklyCapacityHours}
                  onChange={(e) =>
                    onChangeField(
                      'weeklyCapacityHours',
                      Math.max(1, Number(e.target.value) || 40),
                    )
                  }
                  className="input-field w-full"
                />
              </div>
            </div>

            <div>
              <label className="field-label mb-1">Role</label>
              <select
                value={state.role}
                onChange={(e) => onChangeField('role', e.target.value as UserRole)}
                className="select-field w-full"
              >
                <option value="Member">Member — Execute assigned tasks & schedules</option>
                <option value="Admin">Admin — Full project & workspace control</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={onClose} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={onCreateUser}
                disabled={
                  state.loading ||
                  !state.name.trim() ||
                  !state.email.trim() ||
                  state.password.length < 6
                }
                className="btn-primary text-xs"
              >
                {state.loading ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </>
        ) : state.inviteUrl ? (
          <div className="space-y-4">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-700 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Invite link ready!</span>
                <p className="mt-0.5 text-emerald-700">
                  Share this link so your teammate can register with the{' '}
                  <strong>{state.role}</strong> role.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={state.inviteUrl}
                className="input-field flex-1 text-xs font-mono bg-slate-50"
              />
              <button
                type="button"
                onClick={onCopyLink}
                className="btn-secondary text-xs shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {state.copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button type="button" onClick={onClose} className="btn-primary text-xs">
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div>
              <label className="field-label mb-1">
                Email Address <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <div className="input-icon-wrapper">
                <Mail className="input-icon w-4 h-4" />
                <input
                  type="email"
                  value={state.email}
                  onChange={(e) => onChangeField('email', e.target.value)}
                  placeholder="teammate@company.com (optional)"
                  className="input-field w-full"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Leave empty to generate a single-use shareable signup link, or enter an email to bind the invite.
              </p>
            </div>

            <div>
              <label className="field-label mb-1">Role for Invited User</label>
              <select
                value={state.role}
                onChange={(e) => onChangeField('role', e.target.value as UserRole)}
                className="select-field w-full"
              >
                <option value="Member">Member — Execute assigned tasks & schedules</option>
                <option value="Admin">Admin — Full project & workspace control</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={onClose} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={onGenerateInvite}
                disabled={state.loading}
                className="btn-primary text-xs"
              >
                {state.loading ? 'Generating...' : 'Generate Invite Link'}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
