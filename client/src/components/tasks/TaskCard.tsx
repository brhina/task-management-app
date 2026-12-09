import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDraggable } from '@dnd-kit/core';
import { CheckSquare, Calendar, FolderKanban, Zap, ListTree, ChevronDown } from 'lucide-react';
import { getPriorityColor, getStatusColor } from '../../constants/taskStatus';
import { isOverdue } from '../../utils/dateUtils';
import type { Task } from '../../types';

interface TaskCardProps {
  task: Task;
  showProjectBadge?: boolean;
  onClick?: () => void;
}

export default function TaskCard({ task, showProjectBadge = false, onClick }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task._id,
    data: { task },
  });
  const [subtasksExpanded, setSubtasksExpanded] = useState(false);

  const dueDateOverdue = isOverdue(task.dueDate) && task.status !== 'Completed';
  const checklist = task.todoCheckList || [];
  const completedChecklist = checklist.filter((i) => i.isCompleted).length;

  const projectObj =
    task.projectId && typeof task.projectId === 'object' ? task.projectId : null;
  const sprintObj =
    task.sprintId && typeof task.sprintId === 'object' ? task.sprintId : null;

  const subtasks = task.subtasks || [];
  const totalSubtasks = task.subtaskCount ?? subtasks.length;
  const completedSubtasks =
    task.completedSubtaskCount ?? subtasks.filter((s) => s.status === 'Completed').length;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onClick}
      className={`
        rounded-xl p-3.5 cursor-grab active:cursor-grabbing transition-all space-y-2.5
        ${
          isDragging
            ? 'opacity-40 bg-primary-light/20 border-2 border-dashed border-primary/50'
            : 'bg-white border border-slate-200/90 shadow-sm hover:border-primary/40 hover:shadow-md'
        }
      `}
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-xs font-bold text-slate-800 line-clamp-2 flex-1 leading-snug">
          {task.title}
        </h4>
        <span
          className={`shrink-0 inline-flex px-1.5 py-0.5 text-[10px] font-bold rounded ${getPriorityColor(task.priority)}`}
        >
          {task.priority}
        </span>
      </div>

      {task.description && (
        <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">{task.description}</p>
      )}

      {/* Relation & Execution Metadata Chips */}
      {(showProjectBadge && projectObj) ||
      sprintObj ||
      checklist.length > 0 ||
      totalSubtasks > 0 ||
      (task.category && task.category.trim()) ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {showProjectBadge && projectObj?.name && (
            <Link
              to={`/projects/${projectObj._id}`}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary-light/70 text-primary hover:bg-primary-light border border-primary/20 text-[10px] font-semibold truncate max-w-[140px]"
              title={`Project: ${projectObj.name}`}
            >
              <FolderKanban className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{projectObj.name}</span>
            </Link>
          )}
          {sprintObj?.name && (
            <Link
              to={`/sprints/${sprintObj._id}/board`}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/80 text-[10px] font-semibold truncate max-w-[120px]"
              title={`Sprint: ${sprintObj.name}`}
            >
              <Zap className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{sprintObj.name}</span>
            </Link>
          )}
          {task.category && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200/80 text-[10px] font-medium truncate max-w-[120px]">
              {task.category}
            </span>
          )}
          {checklist.length > 0 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200/80 text-[10px] font-semibold tabular-nums">
              <CheckSquare className="w-3 h-3 text-primary" />
              {completedChecklist}/{checklist.length}
            </span>
          )}
          {totalSubtasks > 0 && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setSubtasksExpanded((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold tabular-nums transition-colors"
              title="Toggle nested subtasks"
            >
              <ListTree className="w-3 h-3 text-primary" />
              <span>
                {completedSubtasks}/{totalSubtasks} subtasks
              </span>
              <ChevronDown
                className={`w-2.5 h-2.5 text-slate-400 transition-transform ${
                  subtasksExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
      ) : null}

      {/* Expandable Nested Subtasks Inside Card */}
      {subtasksExpanded && subtasks.length > 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="rounded-lg bg-slate-50 border border-slate-200/80 p-2 space-y-1.5"
        >
          {subtasks.map((sub) => (
            <Link
              key={sub._id}
              to={`/tasks/${task._id}?subtaskId=${sub._id}`}
              className="flex items-center justify-between gap-2 text-[11px] px-1.5 py-1 rounded hover:bg-white transition-colors"
            >
              <span
                className={`truncate font-medium ${
                  sub.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-700'
                }`}
              >
                {sub.title}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${getStatusColor(
                  sub.status,
                )}`}
              >
                {sub.status}
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* Progress Bar */}
      {task.status !== 'Pending' && task.progress != null && task.progress > 0 && (
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-semibold text-slate-500">
            <span>Progress</span>
            <span className="tabular-nums">{task.progress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-primary rounded-full" style={{ width: `${task.progress}%` }} />
          </div>
        </div>
      )}

      {/* Footer Info */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
        {task.dueDate ? (
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
              dueDateOverdue ? 'text-rose-600' : 'text-slate-500'
            }`}
          >
            <Calendar className="w-3 h-3 shrink-0" />
            {dueDateOverdue
              ? 'Overdue'
              : new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        ) : (
          <span className="text-[10px] text-slate-500">No due date</span>
        )}

        {task.assignedTo && typeof task.assignedTo === 'object' ? (
          <div className="flex items-center gap-1.5 ml-auto min-w-0">
            {task.assignedTo.profileImageUrl ? (
              <img
                className="h-5 w-5 rounded-full ring-1 ring-slate-200 object-cover shrink-0"
                src={task.assignedTo.profileImageUrl}
                alt={task.assignedTo.name}
              />
            ) : (
              <div className="h-5 w-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[9px] font-bold border border-primary/20 shrink-0">
                {task.assignedTo.name?.charAt(0)?.toUpperCase()}
              </div>
            )}
            <span className="text-[10px] font-medium text-slate-600 truncate max-w-[84px]">
              {task.assignedTo.name?.split(' ')[0]}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1 ml-auto text-[10px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/80 shrink-0">
            Unassigned
          </div>
        )}
      </div>
    </div>
  );
}
