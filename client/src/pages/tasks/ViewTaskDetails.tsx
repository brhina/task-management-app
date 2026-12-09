import { useState, useEffect, useContext, useCallback, type FormEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { UserContext } from '../../context/UserContext';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import { getStatusColor, getPriorityColor, TASK_STATUS } from '../../constants/taskStatus';
import { formatDate, getRelativeTime, isOverdue, getDaysUntilDue } from '../../utils/dateUtils';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import PageShell from '../../components/common/PageShell';
import ConfirmModal from '../../components/common/ConfirmModal';
import NavTabs, { type TabItem } from '../../components/common/NavTabs';
import TaskComments from '../../components/tasks/TaskComments';
import TaskActivityFeed from '../../components/tasks/TaskActivityFeed';
import TaskAttachments from '../../components/tasks/TaskAttachments';
import TaskTimeTracking from '../../components/tasks/TaskTimeTracking';
import TaskSubtasks from '../../components/tasks/TaskSubtasks';
import TaskDependencies, { type TaskDependencyItem } from '../../components/tasks/TaskDependencies';
import SubtaskDetailModal from '../../components/tasks/SubtaskDetailModal';
import MentionText from '../../components/common/MentionText';
import { useSocket } from '../../context/SocketContext';
import {
  X,
  Check,
  Edit2,
  Share2,
  Copy,
  Trash2,
  Calendar,
  User as UserIcon,
  Clock,
  Tag,
  Flame,
  Layers,
  AlertTriangle,
  CheckCircle2,
  FileText,
  MessageSquare,
  Paperclip,
  Activity,
  GitCommit,
  Plus,
  Bookmark,
  ChevronRight,
  ShieldAlert,
  FolderKanban,
  Zap,
  Target,
  UsersRound,
} from 'lucide-react';
import type { Task, TodoItem, User, TaskPriority, TaskStatus } from '../../types';

const STATUS_FLOW = [
  {
    value: TASK_STATUS.PENDING,
    label: 'Pending',
    color: 'bg-amber-500/15 text-amber-600 border-amber-500/30 hover:bg-amber-500/25',
  },
  {
    value: TASK_STATUS.IN_PROGRESS,
    label: 'In Progress',
    color: 'bg-blue-500/15 text-blue-600 border-blue-500/30 hover:bg-blue-500/25',
  },
  {
    value: TASK_STATUS.IN_REVIEW,
    label: 'In Review',
    color: 'bg-purple-500/15 text-purple-600 border-purple-500/30 hover:bg-purple-500/25',
  },
  {
    value: TASK_STATUS.COMPLETED,
    label: 'Completed',
    color: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/25',
  },
];

type ActiveTab = 'overview' | 'activity' | 'attachments' | 'comments' | 'dependencies';

export default function ViewTaskDetails() {
  const { user, isAdmin } = useContext(UserContext);
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);
  const [progressDraft, setProgressDraft] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  // Tabs
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');

  // Inline Edits
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');

  const [editingDescription, setEditingDescription] = useState(false);
  const [descValue, setDescValue] = useState('');

  const [newTagInput, setNewTagInput] = useState('');
  const [newBlockerInput, setNewBlockerInput] = useState('');
  const [newChecklistItem, setNewChecklistItem] = useState('');

  // Dependencies & Org Members
  const [dependencies, setDependencies] = useState<TaskDependencyItem[]>([]);
  const [tasksForDeps, setTasksForDeps] = useState<Task[]>([]);
  const [members, setMembers] = useState<User[]>([]);

  // Modals & Actions
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Presence
  const [viewers, setViewers] = useState<Array<{ userId: string; name?: string }>>([]);
  const { socket } = useSocket();

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const fetchTaskDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await api.get(apiPaths.TASKS.GET_TASK_BY_ID.replace(':id', id || ''));
      const fetchedTask: Task = response.data.data;
      if (fetchedTask.parentTaskId) {
        const parentRef = fetchedTask.parentTaskId as { _id?: string; id?: string } | string;
        const parentIdStr =
          typeof parentRef === 'object' && parentRef !== null
            ? String(parentRef._id || parentRef.id || '')
            : String(parentRef || '');
        if (
          parentIdStr &&
          parentIdStr !== id &&
          parentIdStr !== '[object Object]' &&
          /^[0-9a-fA-F]{24}$/.test(parentIdStr)
        ) {
          try {
            const parentResponse = await api.get(apiPaths.TASKS.GET_TASK_BY_ID.replace(':id', parentIdStr));
            const parentTask: Task = parentResponse.data.data;
            setTask(parentTask);
            setTitleValue(parentTask.title || '');
            setDescValue(parentTask.description || '');
            navigate(`/tasks/${parentIdStr}?subtaskId=${fetchedTask._id}`, { replace: true });
            return;
          } catch (parentErr) {
            console.warn('Parent task could not be loaded, displaying subtask directly:', parentErr);
          }
        }
      }
      setTask(fetchedTask);
      setTitleValue(fetchedTask.title || '');
      setDescValue(fetchedTask.description || '');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to load task details'));
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  const fetchDependencies = useCallback(async () => {
    try {
      if (!id) return;
      const res = await api.get(apiPaths.DEPENDENCIES.LIST, { params: { taskId: id } });
      setDependencies(res.data?.data || []);
    } catch (err) {
      console.error('Error fetching dependencies:', err);
    }
  }, [id]);

  const fetchTasksForDependencyPicker = useCallback(async () => {
    try {
      const res = await api.get(apiPaths.TASKS.GET_ALL_TASKS, { params: { topLevel: 'true' } });
      setTasksForDeps(res.data?.data?.tasks || []);
    } catch (err) {
      console.error('Error fetching tasks for dependency picker:', err);
    }
  }, []);

  const fetchMembers = useCallback(async () => {
    try {
      const res = await api.get(apiPaths.USERS.GET_ALL_USERS);
      const list =
        res.data?.data?.users || res.data?.users || (Array.isArray(res.data) ? res.data : []);
      setMembers(list);
    } catch (err) {
      console.error('Error fetching members:', err);
    }
  }, []);

  useEffect(() => {
    fetchTaskDetails();
    fetchDependencies();
    fetchMembers();
    if (isAdmin) fetchTasksForDependencyPicker();
  }, [
    fetchTaskDetails,
    fetchDependencies,
    fetchTasksForDependencyPicker,
    fetchMembers,
    isAdmin,
  ]);

  // Socket Presence
  useEffect(() => {
    if (!socket || !id || !user) return;
    socket.emit('viewing_task', { taskId: id, name: user.name });

    const onPresence = (p: { userId: string; name?: string; viewingTaskId: string | null }) => {
      setViewers((prev) => {
        if (p.viewingTaskId === id) {
          if (prev.some((v) => v.userId === p.userId)) return prev;
          return [...prev, { userId: p.userId, name: p.name }];
        }
        return prev.filter((v) => v.userId !== p.userId);
      });
    };
    socket.on('presence_update', onPresence);

    api
      .get(apiPaths.NOTIFICATIONS.PRESENCE, { params: { taskId: id } })
      .then((r) => {
        const list = ((r.data.data || []) as Array<{ userId: string; name?: string }>).filter(
          (v) => String(v.userId) !== String(user._id)
        );
        setViewers(list);
      })
      .catch(() => {});

    return () => {
      socket.emit('leave_task');
      socket.off('presence_update', onPresence);
    };
  }, [socket, id, user]);

  // Actions
  const handleSaveAsTemplate = async () => {
    if (!id) return;
    try {
      setSavingTemplate(true);
      await api.post(apiPaths.TASKS.SAVE_AS_TEMPLATE.replace(':id', id), {});
      showToast('Task saved as template');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to save template'));
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    showToast('Task link copied to clipboard');
  };

  const handleDeleteTask = async () => {
    if (!id) return;
    try {
      await api.delete(apiPaths.TASKS.DELETE_TASK.replace(':id', id));
      navigate('/tasks');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to delete task'));
    }
  };

  // Field Updates
  const handleUpdateTaskField = async (updateData: Partial<Task>) => {
    if (!id) return;
    try {
      setUpdating(true);
      setError('');
      await api.put(apiPaths.TASKS.UPDATE_TASK.replace(':id', id), updateData);
      await fetchTaskDetails();
      showToast('Updated successfully');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to update task'));
    } finally {
      setUpdating(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    try {
      setUpdating(true);
      setError('');
      await api.put(apiPaths.TASKS.UPDATE_TASK_STATUS.replace(':id', id || ''), {
        status: newStatus,
      });
      await fetchTaskDetails();
      showToast(`Status set to ${newStatus}`);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to update status'));
    } finally {
      setUpdating(false);
    }
  };

  // Title Save
  const handleSaveTitle = async () => {
    if (!titleValue.trim() || titleValue === task?.title) {
      setEditingTitle(false);
      return;
    }
    await handleUpdateTaskField({ title: titleValue.trim() });
    setEditingTitle(false);
  };

  // Description Save
  const handleSaveDescription = async () => {
    if (descValue === task?.description) {
      setEditingDescription(false);
      return;
    }
    await handleUpdateTaskField({ description: descValue });
    setEditingDescription(false);
  };

  // Tag Manager
  const handleAddTag = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTagInput.trim() || !task) return;
    const currentTags = task.tags || [];
    if (currentTags.includes(newTagInput.trim())) return;
    await handleUpdateTaskField({ tags: [...currentTags, newTagInput.trim()] });
    setNewTagInput('');
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!task) return;
    const updated = (task.tags || []).filter((t) => t !== tagToRemove);
    await handleUpdateTaskField({ tags: updated });
  };

  // Blocker Manager
  const handleAddBlocker = async (e: FormEvent) => {
    e.preventDefault();
    if (!newBlockerInput.trim() || !task) return;
    const currentBlockers = task.blockersText || [];
    await handleUpdateTaskField({ blockersText: [...currentBlockers, newBlockerInput.trim()] });
    setNewBlockerInput('');
  };

  const handleRemoveBlocker = async (index: number) => {
    if (!task?.blockersText) return;
    const updated = task.blockersText.filter((_, i) => i !== index);
    await handleUpdateTaskField({ blockersText: updated });
  };

  // Subtask Checklist (if current task is a subtask)
  const handleChecklistUpdate = async (todoCheckList: TodoItem[]) => {
    try {
      setUpdating(true);
      setError('');
      await api.put(apiPaths.TASKS.UPDATE_TASK_CHECKLIST.replace(':id', id || ''), {
        todoCheckList,
      });
      await fetchTaskDetails();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to update checklist'));
    } finally {
      setUpdating(false);
    }
  };

  const handleTodoToggle = async (todoIndex: number, isCompleted: boolean) => {
    if (!task?.todoCheckList) return;
    const updated = [...task.todoCheckList];
    updated[todoIndex] = { ...updated[todoIndex], isCompleted };
    await handleChecklistUpdate(updated);
  };

  const handleAddChecklistItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChecklistItem.trim() || !task) return;
    const newItem: TodoItem = { text: newChecklistItem.trim(), isCompleted: false };
    setNewChecklistItem('');
    await handleChecklistUpdate([...(task.todoCheckList || []), newItem]);
  };

  const handleDeleteChecklistItem = async (index: number) => {
    if (!task?.todoCheckList) return;
    await handleChecklistUpdate(task.todoCheckList.filter((_, i) => i !== index));
  };

  const daysUntilDue = task ? getDaysUntilDue(task.dueDate) : null;
  const currentStatusIdx = task ? STATUS_FLOW.findIndex((s) => s.value === task.status) : -1;
  const canEdit = true;
  const canAssign = isAdmin;
  const canDelete = isAdmin;
  const canManageTemplate = isAdmin;
  const canCreateSubtask = isAdmin;
  const displayedProgress = progressDraft ?? (task?.progress || 0);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-app-bg px-4">
        <div className="text-center p-6 sm:p-8 bg-white rounded-2xl shadow-card border border-gray-200 max-w-md w-full">
          <h2 className="text-xl font-bold text-slate-800 mb-2">Please Log In</h2>
          <p className="text-sm text-slate-500 mb-5">You need to be logged in to view task details.</p>
          <Link to="/login" className="btn-primary text-xs">
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <PageShell title="Task Details" subtitle="Loading task workspace...">
        <div className="flex justify-center py-20">
          <LoadingSpinner size="lg" text="Preparing task details workspace..." />
        </div>
      </PageShell>
    );
  }

  if (!task) {
    return (
      <PageShell title="Task Not Found" subtitle={error || 'The requested task could not be loaded.'}>
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-sm max-w-md mx-auto">
          <p className="text-slate-600 mb-4">{error || 'Task may have been deleted or moved.'}</p>
          <Link to="/tasks" className="btn-primary">
            Back to Tasks List
          </Link>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title=""
      actions={
        <>
          <button type="button" onClick={handleCopyLink} className="btn-secondary text-xs">
            <Copy className="w-3.5 h-3.5" /> Share Link
          </button>

          {canManageTemplate && (
            <button
              type="button"
              onClick={handleSaveAsTemplate}
              disabled={savingTemplate}
              className="btn-secondary text-xs disabled:opacity-50"
            >
              <Bookmark className="w-3.5 h-3.5" /> Save Template
            </button>
          )}

          {canEdit && (
            <Link to={`/tasks/${id}/edit`} className="btn-primary text-xs">
              <Edit2 className="w-3.5 h-3.5" /> Edit Task
            </Link>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="btn-danger text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </>
      }
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 bg-white text-slate-800 px-4 py-2.5 rounded-xl shadow-lg border border-gray-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {error && (
        <div className="mb-4 p-4 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Presence Viewers Banner */}
      {viewers.length > 0 && (
        <div className="mb-4 px-4 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200/60 text-xs text-emerald-800 flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="font-semibold">Active Collaborators:</span>
          <span>
            {viewers.map((v) => v.name || 'User').join(', ')} currently viewing this task
          </span>
        </div>
      )}

      {/* PROJECT HIERARCHY BREADCRUMB */}
      {(() => {
        const proj =
          task.projectId && typeof task.projectId === 'object' ? task.projectId : null;
        const parentObj =
          task.parentTaskId && typeof task.parentTaskId === 'object' ? task.parentTaskId : null;
        if (!proj && !parentObj) return null;
        return (
          <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Link to="/projects" className="hover:text-primary transition-colors">
              Projects
            </Link>
            {proj?.name && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <Link
                  to={`/projects/${proj._id}`}
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  {proj.name}
                </Link>
              </>
            )}
            {parentObj?.title && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <Link to={`/tasks/${parentObj._id}`} className="hover:text-primary truncate max-w-[200px]">
                  {parentObj.title}
                </Link>
              </>
            )}
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-700 truncate max-w-[260px]">{task.title}</span>
          </nav>
        );
      })()}

      {/* HEADER RIBBON & TITLE AREA */}
      <div className="card space-y-4 bg-gradient-to-br from-white via-slate-50/40 to-primary-light/25 border border-slate-200/80 shadow-sm mb-6">
        
        {/* Editable Title */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            {editingTitle ? (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={titleValue}
                  onChange={(e) => setTitleValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTitle();
                    if (e.key === 'Escape') setEditingTitle(false);
                  }}
                  className="flex-1 min-w-[200px] text-lg sm:text-2xl font-bold text-slate-900 border-2 border-primary rounded-xl px-3 py-1.5 focus:outline-none bg-white shadow-sm"
                  autoFocus
                />
                <button
                  onClick={handleSaveTitle}
                  className="p-2 rounded-xl bg-primary text-white hover:bg-primary-hover transition-colors"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setTitleValue(task.title);
                    setEditingTitle(false);
                  }}
                  className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <h1
                onClick={() => canEdit && setEditingTitle(true)}
                className={`text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2 group break-words ${
                  canEdit ? 'cursor-pointer hover:text-primary transition-colors' : ''
                }`}
              >
                <span>{task.title}</span>
                {canEdit && (
                  <Edit2 className="w-4 h-4 text-slate-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0" />
                )}
              </h1>
            )}
          </div>
        </div>

        {/* Quick Ribbon Metadata Badges */}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          {/* Status Badge */}
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full ${getStatusColor(
              task.status
            )}`}
          >
            <div className="w-2 h-2 rounded-full bg-current" />
            {task.status}
          </span>

          {/* Priority Pill */}
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full ${getPriorityColor(
              task.priority
            )}`}
          >
            <Flame className="w-3.5 h-3.5" />
            {task.priority} Priority
          </span>

          {/* Category */}
          {task.category && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              <Layers className="w-3 h-3 text-slate-400" />
              {task.category}
            </span>
          )}

          {/* Due Status */}
          {isOverdue(task.dueDate) && task.status !== TASK_STATUS.COMPLETED && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full bg-rose-100 text-rose-700 border border-rose-200 animate-pulse">
              <AlertTriangle className="w-3.5 h-3.5" />
              Overdue
            </span>
          )}

          {daysUntilDue !== null && daysUntilDue > 0 && daysUntilDue <= 3 && task.status !== TASK_STATUS.COMPLETED && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full bg-amber-100 text-amber-700 border border-amber-200">
              <Clock className="w-3.5 h-3.5" />
              Due {daysUntilDue === 1 ? 'tomorrow' : `in ${daysUntilDue} days`}
            </span>
          )}

          {/* Due Date Badge */}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
            <Calendar className="w-3 h-3 text-slate-400" />
            Due: {formatDate(task.dueDate)}
          </span>
        </div>
      </div>

      {/* TAB NAVIGATION BAR */}
      <NavTabs<ActiveTab>
        tabs={[
          { id: 'overview', label: 'Overview & Subtasks', icon: FileText },
          { id: 'activity', label: 'Activity & Time', icon: Activity },
          {
            id: 'attachments',
            label: 'Attachments',
            icon: Paperclip,
            badge: task.attachments?.length || undefined,
          },
          { id: 'comments', label: 'Discussion', icon: MessageSquare },
          {
            id: 'dependencies',
            label: 'Dependencies',
            icon: GitCommit,
            badge: dependencies.length || undefined,
          },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
        className="mt-6 mb-6"
      />

      {/* MAIN TAB CONTENT GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Main Tab Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* TAB 1: OVERVIEW & SUBTASKS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Description Card */}
              <div className="card space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Task Description
                  </h3>
                  {canEdit && !editingDescription && (
                    <button
                      onClick={() => setEditingDescription(true)}
                      className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center gap-1"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit Description
                    </button>
                  )}
                </div>

                {editingDescription ? (
                  <div className="space-y-2">
                    <textarea
                      value={descValue}
                      onChange={(e) => setDescValue(e.target.value)}
                      rows={5}
                      className="w-full rounded-xl border-2 border-primary p-3 text-sm text-slate-800 focus:outline-none bg-white shadow-sm resize-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => {
                          setDescValue(task.description);
                          setEditingDescription(false);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSaveDescription}
                        className="btn-primary px-4 py-1.5 text-xs font-semibold"
                      >
                        Save Description
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => canEdit && setEditingDescription(true)}
                    className={`p-3.5 rounded-xl bg-slate-50/70 border border-slate-100 text-sm text-slate-700 leading-relaxed ${
                      canEdit ? 'hover:bg-slate-100/70 cursor-pointer transition-colors' : ''
                    }`}
                  >
                    {task.description ? (
                      <MentionText text={task.description} />
                    ) : (
                      <span className="text-slate-400 italic">No description provided. Click to add details.</span>
                    )}
                  </div>
                )}
              </div>

              {/* Tags & Categories Manager */}
              <div className="card space-y-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-slate-400" /> Tags & Categorization
                </h3>

                <div className="flex items-center gap-2 flex-wrap">
                  {(task.tags || []).map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary-light text-primary-hover text-xs font-semibold border border-primary/20 group"
                    >
                      #{t}
                      {canEdit && (
                        <button
                          onClick={() => handleRemoveTag(t)}
                          className="text-primary/70 hover:text-rose-600 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {task.tags?.length === 0 && (
                    <span className="text-xs text-slate-400 italic">No tags added yet.</span>
                  )}
                </div>

                {canEdit && (
                  <form onSubmit={handleAddTag} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add new tag (press Enter)..."
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                    <button
                      type="submit"
                      disabled={!newTagInput.trim()}
                      className="btn-secondary text-xs justify-center disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Tag
                    </button>
                  </form>
                )}
              </div>

              {/* Action Checklist Section */}
              <div className="card space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                    Action Checklist
                  </h3>
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                    {(task.todoCheckList || []).filter((c) => c.isCompleted).length} /{' '}
                    {(task.todoCheckList || []).length} done
                  </span>
                </div>

                <div className="space-y-1.5">
                  {(task.todoCheckList || []).map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 hover:bg-white transition-colors"
                    >
                      <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.isCompleted}
                          onChange={(e) => handleTodoToggle(idx, e.target.checked)}
                          disabled={!canEdit || updating}
                          className="h-4 w-4 text-primary focus:ring-primary/30 rounded border-slate-300 cursor-pointer"
                        />
                        <span
                          className={`text-xs ${
                            item.isCompleted ? 'line-through text-slate-400' : 'text-slate-700 font-medium'
                          }`}
                        >
                          {item.text}
                        </span>
                      </label>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDeleteChecklistItem(idx)}
                          disabled={updating}
                          className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                          title="Remove item"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {(!task.todoCheckList || task.todoCheckList.length === 0) && (
                    <span className="text-xs text-slate-400 italic block">
                      No checklist items yet. Add steps below to track execution progress.
                    </span>
                  )}
                </div>

                {canEdit && (
                  <form onSubmit={handleAddChecklistItem} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add checklist step..."
                      value={newChecklistItem}
                      onChange={(e) => setNewChecklistItem(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                    <button
                      type="submit"
                      disabled={!newChecklistItem.trim() || updating}
                      className="px-3 py-1.5 rounded-xl bg-primary-light text-primary hover:bg-primary/15 border border-primary/25 text-xs font-semibold disabled:opacity-50 transition-colors flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </form>
                )}
              </div>

              {/* Blockers Section */}
              <div className="card space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-rose-600">
                  <ShieldAlert className="w-4 h-4 text-rose-500" /> Reported Blockers
                </h3>

                <div className="space-y-2">
                  {(task.blockersText || []).map((b, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50/70 border border-rose-200/60 text-xs text-rose-800"
                    >
                      <span>{b}</span>
                      {canEdit && (
                        <button
                          onClick={() => handleRemoveBlocker(idx)}
                          className="text-rose-400 hover:text-rose-700 p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {(!task.blockersText || task.blockersText.length === 0) && (
                    <span className="text-xs text-slate-400 italic block">No blockers reported for this task.</span>
                  )}
                </div>

                {canEdit && (
                  <form onSubmit={handleAddBlocker} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Report a blocker..."
                      value={newBlockerInput}
                      onChange={(e) => setNewBlockerInput(e.target.value)}
                      className="flex-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                    />
                    <button
                      type="submit"
                      disabled={!newBlockerInput.trim()}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-xs font-semibold disabled:opacity-50 transition-colors"
                    >
                      Add Blocker
                    </button>
                  </form>
                )}
              </div>

              {/* Subtasks Component */}
              <TaskSubtasks
                parentId={task._id}
                isAdmin={canCreateSubtask}
                detailBasePath="/tasks"
                onProgressChange={fetchTaskDetails}
                members={members}
              />
            </div>
          )}

          {/* TAB 2: ACTIVITY & TIME */}
          {activeTab === 'activity' && (
            <div className="space-y-6">
              <TaskTimeTracking taskId={task._id} canEdit={canEdit} />
              <TaskActivityFeed taskId={task._id} />
            </div>
          )}

          {/* TAB 3: ATTACHMENTS */}
          {activeTab === 'attachments' && (
            <TaskAttachments
              task={task}
              onUpdated={fetchTaskDetails}
              canDelete={canEdit}
              canUpload={canEdit}
            />
          )}

          {/* TAB 4: COMMENTS */}
          {activeTab === 'comments' && (
            <TaskComments
              taskId={task._id}
              members={members}
              canDelete={canEdit}
              canPost={canEdit}
            />
          )}

          {/* TAB 5: DEPENDENCIES */}
          {activeTab === 'dependencies' && (
            <TaskDependencies
              taskId={task._id}
              dependencies={dependencies}
              tasksForDeps={tasksForDeps}
              canEdit={canEdit}
              onUpdated={() => {
                fetchTaskDetails();
                fetchDependencies();
              }}
            />
          )}
        </div>

        {/* Right Column - Sidebar Widgets & Controls */}
        <div className="space-y-6">
          {/* Status Flow Switcher */}
          <div className="card space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Status Progression
            </h3>
            <div className="space-y-2">
              {STATUS_FLOW.map((s, idx) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => handleStatusUpdate(s.value)}
                  disabled={updating || task.status === s.value || !canEdit}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    task.status === s.value
                      ? s.color + ' shadow-sm ring-1 ring-black/5'
                      : 'border-slate-200/80 text-slate-600 hover:bg-slate-100/60 hover:text-slate-800'
                  } disabled:cursor-not-allowed`}
                >
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      idx < currentStatusIdx
                        ? 'bg-emerald-500'
                        : idx === currentStatusIdx
                        ? 'bg-primary'
                        : 'bg-slate-300'
                    }`}
                  />
                  <span>{s.label}</span>
                  {task.status === s.value && <Check className="w-4 h-4 ml-auto text-primary" />}
                </button>
              ))}
            </div>
          </div>

          {/* Progress Slider Widget */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Overall Progress
              </h3>
              <span className="text-sm font-extrabold text-primary tabular-nums">
                {displayedProgress}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={displayedProgress}
              onChange={(e) => setProgressDraft(Number(e.target.value))}
              onMouseUp={() => {
                if (progressDraft !== null && progressDraft !== task.progress) {
                  void handleUpdateTaskField({ progress: progressDraft }).finally(() =>
                    setProgressDraft(null),
                  );
                }
              }}
              onTouchEnd={() => {
                if (progressDraft !== null && progressDraft !== task.progress) {
                  void handleUpdateTaskField({ progress: progressDraft }).finally(() =>
                    setProgressDraft(null),
                  );
                }
              }}
              onKeyUp={() => {
                if (progressDraft !== null && progressDraft !== task.progress) {
                  void handleUpdateTaskField({ progress: progressDraft }).finally(() =>
                    setProgressDraft(null),
                  );
                }
              }}
              disabled={!canEdit}
              className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer accent-primary"
            />
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-300"
                style={{ width: `${displayedProgress}%` }}
              />
            </div>
          </div>

          {/* Assignee Card */}
          {(() => {
            const assignedUser: User | null = task.assignedTo
              ? typeof task.assignedTo === 'object'
                ? task.assignedTo
                : members.find((m) => String(m._id) === String(task.assignedTo)) || null
              : null;

            return (
              <div className="card space-y-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                  <span>Assignee</span>
                  <UserIcon className="w-4 h-4 text-primary" />
                </h3>

                {assignedUser ? (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 shadow-sm">
                    {assignedUser.profileImageUrl ? (
                      <img
                        className="h-10 w-10 rounded-full ring-2 ring-primary/25 object-cover shadow-sm shrink-0"
                        src={assignedUser.profileImageUrl}
                        alt={assignedUser.name || 'Assignee'}
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-primary/15 text-primary border border-primary/25 flex items-center justify-center font-extrabold text-sm shadow-sm shrink-0">
                        {assignedUser.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {assignedUser.name || 'Assigned Member'}
                      </div>
                      {assignedUser.email && (
                        <div className="text-[11px] text-slate-500 truncate">{assignedUser.email}</div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-500 italic flex items-center gap-2">
                    <UserIcon className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Currently Unassigned</span>
                  </div>
                )}

                {canAssign && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      {assignedUser ? 'Reassign Task' : 'Select Assignee'}
                    </label>
                    <select
                      value={typeof task.assignedTo === 'object' ? task.assignedTo?._id : task.assignedTo || ''}
                      onChange={(e) => handleUpdateTaskField({ assignedTo: e.target.value || null })}
                      className="w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer shadow-sm"
                    >
                      <option value="">-- Unassigned --</option>
                      {members.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Project, Sprint & Hierarchy Relations Card */}
          {(() => {
            const proj =
              task.projectId && typeof task.projectId === 'object' ? task.projectId : null;
            const sprintObj =
              task.sprintId && typeof task.sprintId === 'object' ? task.sprintId : null;
            const teamObj =
              task.teamId && typeof task.teamId === 'object' ? task.teamId : null;
            const goalList = (task.goalIds || []).filter(
              (g): g is { _id: string; title?: string; status?: string } =>
                Boolean(g && typeof g === 'object'),
            );

            return (
              <div className="card space-y-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                  <span>Project &amp; Relations</span>
                  <FolderKanban className="w-4 h-4 text-primary" />
                </h3>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <span className="text-slate-500 font-medium">Project</span>
                    {proj?.name ? (
                      <Link
                        to={`/projects/${proj._id}`}
                        className="font-bold text-primary hover:underline truncate max-w-[160px]"
                      >
                        {proj.name}
                      </Link>
                    ) : (
                      <span className="text-slate-400 italic">Not assigned</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <span className="text-slate-500 font-medium flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-indigo-500" /> Sprint
                    </span>
                    {sprintObj?.name ? (
                      <Link
                        to={`/sprints/${sprintObj._id}/board`}
                        className="font-bold text-indigo-700 hover:underline truncate max-w-[160px]"
                      >
                        {sprintObj.name}
                      </Link>
                    ) : (
                      <span className="text-slate-400 italic">Backlog</span>
                    )}
                  </div>

                  {teamObj?.name && (
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                      <span className="text-slate-500 font-medium flex items-center gap-1">
                        <UsersRound className="w-3.5 h-3.5 text-slate-400" /> Team
                      </span>
                      <span className="font-semibold text-slate-800 truncate max-w-[160px]">
                        {teamObj.name}
                      </span>
                    </div>
                  )}

                  {goalList.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                      <span className="text-slate-500 font-medium flex items-center gap-1">
                        <Target className="w-3.5 h-3.5 text-emerald-500" /> Linked Goals
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {goalList.map((g) => (
                          <Link
                            key={g._id}
                            to={`/goals/${g._id}`}
                            className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:text-primary hover:border-primary/40"
                          >
                            {g.title || 'Goal'}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Effort & Impact Card */}
          <div className="card space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Effort & Impact Scores
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500">Estimated Effort</div>
                <div className="text-base font-extrabold text-slate-800 mt-1 flex items-center gap-1">
                  <Clock className="w-4 h-4 text-primary" />
                  {task.effortHours || 1} hrs
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500">Impact Score</div>
                <div className="text-base font-extrabold text-slate-800 mt-1 flex items-center gap-1">
                  <Flame className="w-4 h-4 text-amber-500" />
                  {task.impactScore || 5} / 10
                </div>
              </div>
            </div>
          </div>

          {/* Dates & Timeline Info */}
          <div className="card space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Timeline Details
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Due Date</span>
                <span className="font-semibold text-slate-800">{formatDate(task.dueDate)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Created</span>
                <span className="font-semibold text-slate-600">{getRelativeTime(task.createdAt)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Last Updated</span>
                <span className="font-semibold text-slate-600">{getRelativeTime(task.updatedAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* DELETE CONFIRMATION MODAL */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteTask}
        title="Delete Task"
        message={`Are you sure you want to permanently delete "${task.title}" and its subtasks? This action cannot be undone.`}
        confirmText="Permanently Delete"
      />

      {/* SUBTASK DETAIL MODAL */}
      {(() => {
        const searchParams = new URLSearchParams(location.search);
        const activeSubtaskId = searchParams.get('subtaskId');
        if (!activeSubtaskId) return null;
        return (
          <SubtaskDetailModal
            isOpen={!!activeSubtaskId}
            subtaskId={activeSubtaskId}
            onClose={() => {
              navigate(`/tasks/${task?._id || id}`, { replace: true });
            }}
            onUpdated={() => {
              fetchTaskDetails();
            }}
            isAdmin={canEdit}
            members={members}
          />
        );
      })()}
    </PageShell>
  );
}
