import { useContext, useEffect, useMemo, useState } from 'react';
import { Folder, Plus, RefreshCw } from 'lucide-react';
import PageShell from '../../components/common/PageShell';
import FilterToolbar from '../../components/common/FilterToolbar';
import ProjectBoard from '../../components/projects/ProjectBoard';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { UserContext } from '../../context/UserContext';
import CreateProject from './CreateProject';
import { EditProjectModal } from './EditProject';
import CreateTask from '../tasks/CreateTask';
import type { Project, ProjectStatus } from '../../types';

const STATUS_OPTIONS: ProjectStatus[] = ['Planned', 'Active', 'Paused', 'Completed', 'Archived'];

interface ProjectsProps {
  initialEditingProjectId?: string | null;
  onModalClose?: () => void;
}

function Projects({ initialEditingProjectId, onModalClose }: ProjectsProps = {}) {
  const { user, isAdmin } = useContext(UserContext);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'targetDate' | 'progress' | 'name'>('newest');
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(initialEditingProjectId || null);
  const [createTaskProjectId, setCreateTaskProjectId] = useState<string | null>(null);
  const [expandAllTasks, setExpandAllTasks] = useState(false);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(apiPaths.PROJECTS.LIST);
      setProjects(res.data?.data?.projects || []);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to load projects'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleProjectStatusChange = async (projectId: string, nextStatus: ProjectStatus) => {
    const previous = projects;
    setProjects((prev) =>
      prev.map((p) => (p._id === projectId ? { ...p, status: nextStatus } : p)),
    );
    try {
      await api.put(apiPaths.PROJECTS.UPDATE.replace(':id', projectId), {
        status: nextStatus,
      });
    } catch (err: unknown) {
      setProjects(previous);
      setError(getApiErrorMessage(err, 'Failed to update project status'));
    }
  };

  const filteredProjects = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = projects.filter((p) => {
      const matchesStatus = !statusFilter || p.status === statusFilter;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });

    return list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'progress') {
        return (b.metrics?.progressPercent ?? 0) - (a.metrics?.progressPercent ?? 0);
      }
      if (sortBy === 'targetDate') {
        if (!a.targetDate) return 1;
        if (!b.targetDate) return -1;
        return new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [projects, statusFilter, searchTerm, sortBy]);

  if (!user) {
    return (
      <PageShell title="Access Denied" subtitle="You don't have permission to access this page." />
    );
  }

  return (
    <PageShell
      title="Projects"
      actions={
        <>
          <button type="button" onClick={fetchProjects} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setShowCreateProject(true)} className="btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {error && <div className="alert-error">{error}</div>}

        {/* Reusable Search & Filter Toolbar */}
        <FilterToolbar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search projects..."
          filters={[
            {
              id: 'statusFilter',
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: '', label: 'All Statuses' },
                ...STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
              ],
            },
          ]}
          sort={{
            value: sortBy,
            onChange: (val) => setSortBy(val as typeof sortBy),
            options: [
              { value: 'newest', label: 'Sort: Newest' },
              { value: 'targetDate', label: 'Sort: Target Date' },
              { value: 'progress', label: 'Sort: Progress' },
              { value: 'name', label: 'Sort: Name' },
            ],
          }}
          resultLabel={`${filteredProjects.length} project${filteredProjects.length === 1 ? '' : 's'}`}
          actions={
            <button
              type="button"
              onClick={() => setExpandAllTasks((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                expandAllTasks
                  ? 'bg-primary-light text-primary border-primary/25'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {expandAllTasks ? 'Hide Nested Tasks' : 'Expand Nested Tasks'}
            </button>
          }
        />

        {/* Kanban Board */}
        {loading ? (
          <div className="card p-16 flex justify-center">
            <div className="animate-spin rounded-full h-10 w-10 border-4 border-slate-200 border-t-primary" />
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="card p-12 text-center text-slate-500">
            <Folder className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h4 className="text-base font-bold text-slate-700">No Projects Found</h4>
            <p className="text-xs text-slate-500 mt-1">
              {projects.length === 0 ? 'Create your first project to get started.' : 'No projects match your filters.'}
            </p>
          </div>
        ) : (
          <ProjectBoard
            projects={filteredProjects}
            isAdmin={isAdmin}
            expandAllTasks={expandAllTasks}
            onStatusChange={handleProjectStatusChange}
            onEditProject={(projectId) => setEditingProjectId(projectId)}
            onAddTask={(projectId) => setCreateTaskProjectId(projectId)}
          />
        )}
      </div>

      <CreateProject
        isOpen={showCreateProject}
        onClose={() => setShowCreateProject(false)}
        onCreated={fetchProjects}
      />
      <EditProjectModal
        isOpen={!!editingProjectId}
        projectId={editingProjectId}
        onClose={() => {
          setEditingProjectId(null);
          onModalClose?.();
        }}
        onUpdated={fetchProjects}
      />
      <CreateTask
        isOpen={!!createTaskProjectId}
        onClose={() => setCreateTaskProjectId(null)}
        defaultProjectId={createTaskProjectId || ''}
        onCreated={fetchProjects}
      />
    </PageShell>
  );
}

export default Projects;
