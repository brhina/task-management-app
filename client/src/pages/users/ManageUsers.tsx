import { useState, useEffect, useContext } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  UserPlus,
  Users,
  UsersRound,
  Plus,
  BarChart2,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { UserContext } from '../../context/UserContext';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import PageShell from '../../components/common/PageShell';
import NavTabs from '../../components/common/NavTabs';
import ConfirmModal from '../../components/common/ConfirmModal';
import type { Task, Project } from '../../types';

import ChangeRoleModal, {
  type MemberForRoleChange,
} from '../../components/users/ChangeRoleModal';
import MembersTab from '../../components/users/MembersTab';
import TeamsTab from '../../components/users/TeamsTab';
import UserTeamsModal, {
  type UserWithTaskCounts,
  type Team,
} from '../../components/users/UserTeamsModal';
import TeamFormModal from '../../components/users/TeamFormModal';
import InviteMemberModal, { type InviteModalState } from '../../components/users/InviteMemberModal';

function ManageUsers() {
  const { user, isAdmin } = useContext(UserContext);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'teams' ? 'teams' : 'members';

  const [users, setUsers] = useState<UserWithTaskCounts[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modals state
  const [inviteModal, setInviteModal] = useState<InviteModalState>({
    isOpen: false,
    mode: 'create',
    name: '',
    email: '',
    password: '',
    role: 'Member',
    weeklyCapacityHours: 40,
    loading: false,
    error: '',
    inviteUrl: null,
    copied: false,
  });

  const [changeRoleModal, setChangeRoleModal] = useState<{
    isOpen: boolean;
    member: MemberForRoleChange | null;
  }>({
    isOpen: false,
    member: null,
  });

  const [userTeamsModal, setUserTeamsModal] = useState<{
    isOpen: boolean;
    targetUser: UserWithTaskCounts | null;
    selectedTeamIds: string[];
    saving: boolean;
    error: string;
  }>({
    isOpen: false,
    targetUser: null,
    selectedTeamIds: [],
    saving: false,
    error: '',
  });

  const [teamFormModal, setTeamFormModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    teamId?: string;
    name: string;
    description: string;
    leadId: string;
    memberIds: string[];
    parentTeamId: string;
    saving: boolean;
    error: string;
  }>({
    isOpen: false,
    mode: 'create',
    name: '',
    description: '',
    leadId: '',
    memberIds: [],
    parentTeamId: '',
    saving: false,
    error: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError('');
      const [usersRes, tasksRes, projectsRes, teamsRes] = await Promise.all([
        api.get(apiPaths.USERS.GET_ALL_USERS),
        api.get(apiPaths.TASKS.GET_ALL_TASKS, { params: { topLevel: 'true' } }),
        api.get(apiPaths.PROJECTS.LIST),
        api.get(apiPaths.TEAMS.LIST).catch(() => ({ data: { data: [] } })),
      ]);

      const userList = Array.isArray(usersRes.data)
        ? usersRes.data
        : usersRes.data?.users || usersRes.data?.data || [];
      setUsers(userList);
      setTasks(tasksRes.data?.data?.tasks || []);
      setProjects(projectsRes.data?.data?.projects || []);
      setTeams(teamsRes.data?.data || []);
    } catch {
      setError('Failed to load data. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tab: 'members' | 'teams') => {
    setSearchParams({ tab });
  };

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
    loading: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    loading: false,
  });

  // ----------------------------------------------------
  // Member Helpers & Handlers
  // ----------------------------------------------------
  const handleDeleteUser = (userId: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Remove Member',
      message: 'Are you sure you want to delete this member from the organization? This action cannot be undone.',
      loading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, loading: true }));
        try {
          await api.delete(apiPaths.USERS.DELETE_USER.replace(':id', userId));
          setSuccessMsg('Member removed successfully');
          setTimeout(() => setSuccessMsg(''), 3000);
          fetchData();
        } catch (err: unknown) {
          setError(getApiErrorMessage(err, 'Failed to delete user'));
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false, loading: false }));
        }
      },
    });
  };

  const getUserTeams = (userId: string) => {
    return teams.filter((t) =>
      (t.memberIds || []).some((m) => (typeof m === 'string' ? m === userId : m._id === userId))
    );
  };

  const handleOpenUserTeamsModal = (u: UserWithTaskCounts) => {
    const userTeams = getUserTeams(u._id);
    setUserTeamsModal({
      isOpen: true,
      targetUser: u,
      selectedTeamIds: userTeams.map((t) => t._id),
      saving: false,
      error: '',
    });
  };

  const handleSaveUserTeams = async () => {
    const targetUser = userTeamsModal.targetUser;
    if (!targetUser) return;

    setUserTeamsModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      const targetId = targetUser._id;
      const initialTeamIds = getUserTeams(targetId).map((t) => t._id);
      const selected = userTeamsModal.selectedTeamIds;

      const teamsToJoin = selected.filter((id) => !initialTeamIds.includes(id));
      const teamsToLeave = initialTeamIds.filter((id) => !selected.includes(id));

      const updatePromises = [];

      for (const tId of teamsToJoin) {
        const teamObj = teams.find((t) => t._id === tId);
        if (teamObj) {
          const currentMemberIds = (teamObj.memberIds || []).map((m) =>
            typeof m === 'string' ? m : m._id
          );
          if (!currentMemberIds.includes(targetId)) {
            updatePromises.push(
              api.put(apiPaths.TEAMS.UPDATE.replace(':id', tId), {
                memberIds: [...currentMemberIds, targetId],
              })
            );
          }
        }
      }

      for (const tId of teamsToLeave) {
        const teamObj = teams.find((t) => t._id === tId);
        if (teamObj) {
          const currentMemberIds = (teamObj.memberIds || []).map((m) =>
            typeof m === 'string' ? m : m._id
          );
          updatePromises.push(
            api.put(apiPaths.TEAMS.UPDATE.replace(':id', tId), {
              memberIds: currentMemberIds.filter((id) => id !== targetId),
            })
          );
        }
      }

      await Promise.all(updatePromises);
      setUserTeamsModal((prev) => ({ ...prev, isOpen: false, saving: false }));
      setSuccessMsg(`Updated teams for ${targetUser.name}`);
      setTimeout(() => setSuccessMsg(''), 3000);
      fetchData();
    } catch (err: unknown) {
      setUserTeamsModal((prev) => ({
        ...prev,
        saving: false,
        error: getApiErrorMessage(err, 'Failed to update team assignments'),
      }));
    }
  };

  // ----------------------------------------------------
  // Invite Modal Handlers
  // ----------------------------------------------------
  const handleOpenInviteModal = () => {
    setInviteModal({
      isOpen: true,
      mode: 'create',
      name: '',
      email: '',
      password: '',
      role: 'Member',
      weeklyCapacityHours: 40,
      loading: false,
      error: '',
      inviteUrl: null,
      copied: false,
    });
  };

  const handleCloseInviteModal = () => {
    setInviteModal((prev) => ({ ...prev, isOpen: false }));
  };

  const handleCreateUser = async () => {
    setInviteModal((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      await api.post(apiPaths.USERS.CREATE_USER, {
        name: inviteModal.name.trim(),
        email: inviteModal.email.trim(),
        password: inviteModal.password,
        role: inviteModal.role,
        weeklyCapacityHours: inviteModal.weeklyCapacityHours,
      });
      handleCloseInviteModal();
      setSuccessMsg('Member created successfully');
      setTimeout(() => setSuccessMsg(''), 3000);
      fetchData();
    } catch (err: unknown) {
      const errorMessage = getApiErrorMessage(err, 'Failed to create user');
      setInviteModal((prev) => ({ ...prev, loading: false, error: errorMessage }));
    }
  };

  const handleGenerateInvite = async () => {
    setInviteModal((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const payload: { email?: string; role: 'Admin' | 'Member' } = {
        role: inviteModal.role,
      };
      if (inviteModal.email.trim()) {
        payload.email = inviteModal.email.trim();
      }
      const response = await api.post(apiPaths.USERS.INVITE, payload);
      const { inviteUrl } = response.data;
      setInviteModal((prev) => ({ ...prev, loading: false, inviteUrl }));
    } catch (err: unknown) {
      const errorMessage = getApiErrorMessage(err, 'Failed to generate invite link');
      setInviteModal((prev) => ({ ...prev, loading: false, error: errorMessage }));
    }
  };

  const copyInviteLink = async () => {
    if (inviteModal.inviteUrl) {
      try {
        await navigator.clipboard.writeText(inviteModal.inviteUrl);
        setInviteModal((prev) => ({ ...prev, copied: true }));
        setTimeout(() => {
          setInviteModal((prev) => ({ ...prev, copied: false }));
        }, 2000);
      } catch (err) {
        console.error('Failed to copy:', err);
      }
    }
  };

  // ----------------------------------------------------
  // Teams Tab Handlers (Create, Edit, Delete, Dashboard)
  // ----------------------------------------------------
  const handleOpenCreateTeam = () => {
    setTeamFormModal({
      isOpen: true,
      mode: 'create',
      name: '',
      description: '',
      leadId: '',
      memberIds: [],
      parentTeamId: '',
      saving: false,
      error: '',
    });
  };

  const handleOpenEditTeam = (team: Team) => {
    const leadId = typeof team.leadId === 'string' ? team.leadId : team.leadId?._id || '';
    const parentId = typeof team.parentTeamId === 'string' ? team.parentTeamId : team.parentTeamId?._id || '';
    const memberIds = (team.memberIds || []).map((m) => (typeof m === 'string' ? m : m._id));

    setTeamFormModal({
      isOpen: true,
      mode: 'edit',
      teamId: team._id,
      name: team.name,
      description: team.description || '',
      leadId,
      memberIds,
      parentTeamId: parentId,
      saving: false,
      error: '',
    });
  };

  const handleSaveTeam = async () => {
    if (!teamFormModal.name.trim()) {
      setTeamFormModal((prev) => ({ ...prev, error: 'Team name is required' }));
      return;
    }

    setTeamFormModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      const payload = {
        name: teamFormModal.name.trim(),
        description: teamFormModal.description.trim(),
        leadId: teamFormModal.leadId || undefined,
        memberIds: teamFormModal.memberIds,
        parentTeamId: teamFormModal.parentTeamId || undefined,
      };

      if (teamFormModal.mode === 'create') {
        await api.post(apiPaths.TEAMS.CREATE, payload);
        setSuccessMsg('Team created successfully');
      } else if (teamFormModal.teamId) {
        await api.put(apiPaths.TEAMS.UPDATE.replace(':id', teamFormModal.teamId), payload);
        setSuccessMsg('Team updated successfully');
      }

      setTeamFormModal((prev) => ({ ...prev, isOpen: false, saving: false }));
      setTimeout(() => setSuccessMsg(''), 3000);
      fetchData();
    } catch (err: unknown) {
      setTeamFormModal((prev) => ({
        ...prev,
        saving: false,
        error: getApiErrorMessage(err, 'Failed to save team'),
      }));
    }
  };

  const handleDeleteTeam = (teamId: string, teamName: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Team',
      message: `Are you sure you want to delete "${teamName}"? This action cannot be undone.`,
      loading: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, loading: true }));
        try {
          await api.delete(apiPaths.TEAMS.DELETE.replace(':id', teamId));
          setSuccessMsg('Team deleted successfully');
          setTimeout(() => setSuccessMsg(''), 3000);
          fetchData();
        } catch (err: unknown) {
          setError(getApiErrorMessage(err, 'Failed to delete team'));
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false, loading: false }));
        }
      },
    });
  };

  const handleOpenTeamDashboard = (team: Team) => {
    navigate(`/teams/${team._id}/performance`);
  };

  if (!user || !isAdmin) {
    return (
      <PageShell title="Access Denied" subtitle="Only Admins can access Users & Teams management." />
    );
  }

  return (
    <PageShell
      title="Users & Teams"
      actions={
        <>
          <button type="button" onClick={fetchData} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {activeTab === 'members' && isAdmin && (
            <button type="button" onClick={handleOpenInviteModal} className="btn-primary text-xs">
              <UserPlus className="w-3.5 h-3.5" />
              Add Member / Invite
            </button>
          )}
          {activeTab === 'teams' && isAdmin && (
            <button type="button" onClick={handleOpenCreateTeam} className="btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" />
              Create Team
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {error && <div className="alert-error mb-2">{error}</div>}
        {successMsg && (
          <div className="alert-success text-xs font-semibold">
            {successMsg}
          </div>
        )}

        {/* Navigation Tabs */}

        {/* Unified Tab Navigation */}
        <div className="pb-1">
          <NavTabs<'members' | 'teams'>
            tabs={[
              { id: 'members', label: 'Members', icon: Users, badge: users.length },
              { id: 'teams', label: 'Teams', icon: UsersRound, badge: teams.length },
            ]}
            activeTab={activeTab}
            onChange={handleTabChange}
          />
        </div>

        {/* TAB 1: MEMBERS */}
        {activeTab === 'members' && (
          <MembersTab
            users={users}
            teams={teams}
            tasks={tasks}
            projects={projects}
            loading={loading}
            isAdmin={isAdmin}
            currentUserId={user._id}
            onOpenUserTeamsModal={(u) => handleOpenUserTeamsModal(u)}
            onOpenChangeRoleModal={(member) => setChangeRoleModal({ isOpen: true, member })}
            onDeleteUser={handleDeleteUser}
          />
        )}

        {/* TAB 2: TEAMS */}
        {activeTab === 'teams' && (
          <TeamsTab
            teams={teams}
            loading={loading}
            isAdmin={isAdmin}
            onOpenCreateTeam={handleOpenCreateTeam}
            onOpenEditTeam={handleOpenEditTeam}
            onDeleteTeam={handleDeleteTeam}
            onOpenTeamDashboard={handleOpenTeamDashboard}
          />
        )}
      </div>

      {/* User Teams Modal */}
      <UserTeamsModal
        isOpen={userTeamsModal.isOpen}
        onClose={() =>
          setUserTeamsModal({
            isOpen: false,
            targetUser: null,
            selectedTeamIds: [],
            saving: false,
            error: '',
          })
        }
        targetUser={userTeamsModal.targetUser}
        selectedTeamIds={userTeamsModal.selectedTeamIds}
        onToggleTeam={(teamId, checked) =>
          setUserTeamsModal((prev) => ({
            ...prev,
            selectedTeamIds: checked
              ? [...prev.selectedTeamIds, teamId]
              : prev.selectedTeamIds.filter((id) => id !== teamId),
          }))
        }
        onSave={handleSaveUserTeams}
        saving={userTeamsModal.saving}
        error={userTeamsModal.error}
        teams={teams}
      />

      {/* Team Form Modal */}
      <TeamFormModal
        isOpen={teamFormModal.isOpen}
        onClose={() => setTeamFormModal((prev) => ({ ...prev, isOpen: false }))}
        mode={teamFormModal.mode}
        name={teamFormModal.name}
        description={teamFormModal.description}
        leadId={teamFormModal.leadId}
        memberIds={teamFormModal.memberIds}
        parentTeamId={teamFormModal.parentTeamId}
        onChangeField={(field: string, value: string | string[]) => setTeamFormModal((prev) => ({ ...prev, [field]: value }))}
        onSave={handleSaveTeam}
        saving={teamFormModal.saving}
        error={teamFormModal.error}
        users={users}
        teams={teams}
        editingTeamId={teamFormModal.teamId}
      />



      {/* Invite Member Modal */}
      <InviteMemberModal
        state={inviteModal}
        onClose={handleCloseInviteModal}
        onChangeMode={(mode) =>
          setInviteModal((prev) => ({ ...prev, mode, error: '', inviteUrl: null }))
        }
        onChangeField={(field, value) =>
          setInviteModal((prev) => ({ ...prev, [field]: value }))
        }
        onCreateUser={handleCreateUser}
        onGenerateInvite={handleGenerateInvite}
        onCopyLink={copyInviteLink}
      />

      <ChangeRoleModal
        isOpen={changeRoleModal.isOpen}
        member={changeRoleModal.member}
        onClose={() => setChangeRoleModal({ isOpen: false, member: null })}
        onSuccess={() => {
          setSuccessMsg('Member role updated successfully');
          setTimeout(() => setSuccessMsg(''), 3000);
          fetchData();
        }}
      />

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        loading={confirmModal.loading}
      />
    </PageShell>
  );
}

export default ManageUsers;
