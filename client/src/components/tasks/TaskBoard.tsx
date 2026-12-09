import { useCallback, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { ChevronDown } from 'lucide-react';
import TaskCard from './TaskCard';
import type { Task, TaskStatus } from '../../types';

const COLUMNS: { status: TaskStatus; label: string; color: string; headerBg: string }[] = [
  {
    status: 'Pending',
    label: 'Pending',
    color: 'text-amber-700',
    headerBg: 'bg-amber-50 border-amber-200',
  },
  {
    status: 'In Progress',
    label: 'In Progress',
    color: 'text-primary-hover',
    headerBg: 'bg-primary-light border-primary/25',
  },
  {
    status: 'In Review',
    label: 'In Review',
    color: 'text-purple-700',
    headerBg: 'bg-purple-50 border-purple-200',
  },
  {
    status: 'Completed',
    label: 'Completed',
    color: 'text-emerald-700',
    headerBg: 'bg-emerald-50 border-emerald-200',
  },
];

function DroppableColumn({
  column,
  droppableId,
  tasks,
  showProjectBadge,
  onTaskClick,
}: {
  column: (typeof COLUMNS)[number];
  droppableId: string;
  tasks: Task[];
  showProjectBadge: boolean;
  onTaskClick?: (taskId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: droppableId });
  const [mobileExpanded, setMobileExpanded] = useState(true);

  return (
    <div className="flex flex-col min-w-0">
      <button
        type="button"
        onClick={() => setMobileExpanded((prev) => !prev)}
        className={`flex items-center justify-between px-3.5 py-2.5 border text-left transition-colors md:cursor-default ${
          mobileExpanded ? 'rounded-t-xl' : 'rounded-xl md:rounded-b-none md:rounded-t-xl'
        } ${column.headerBg}`}
        aria-expanded={mobileExpanded}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h3 className={`text-xs font-bold truncate ${column.color}`}>{column.label}</h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-full px-2 py-0.5 tabular-nums shadow-sm">
            {tasks.length}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 transition-transform md:hidden ${
              mobileExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      <div
        ref={setNodeRef}
        className={`
          flex-1 rounded-b-xl p-3 space-y-3 min-h-[160px] xl:min-h-[200px] transition-colors border-x border-b border-gray-200/80
          ${mobileExpanded ? 'flex flex-col' : 'hidden md:flex md:flex-col'}
          ${isOver ? 'bg-primary/5 ring-2 ring-inset ring-primary/30' : 'bg-slate-100/60'}
        `}
      >
        {tasks.map((task) => (
          <TaskCard
            key={task._id}
            task={task}
            showProjectBadge={showProjectBadge}
            onClick={() => onTaskClick?.(task._id)}
          />
        ))}
        {tasks.length === 0 && (
          <div className="flex items-center justify-center flex-1 min-h-[100px] text-xs font-medium text-slate-400 italic">
            No {column.label.toLowerCase()} tasks
          </div>
        )}
      </div>
    </div>
  );
}

interface TaskBoardProps {
  tasks: Task[];
  droppablePrefix?: string;
  showProjectBadge?: boolean;
  onTaskClick?: (taskId: string) => void;
}

export default function TaskBoard({
  tasks,
  droppablePrefix = '',
  showProjectBadge = false,
  onTaskClick,
}: TaskBoardProps) {
  const tasksByStatus = useCallback(
    (status: TaskStatus) => {
      return tasks.filter((t) => t.status === status);
    },
    [tasks],
  );

  return (
    <div className="w-full">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4 items-start">
        {COLUMNS.map((column) => (
          <DroppableColumn
            key={column.status}
            column={column}
            droppableId={droppablePrefix ? `${droppablePrefix}::${column.status}` : column.status}
            tasks={tasksByStatus(column.status)}
            showProjectBadge={showProjectBadge}
            onTaskClick={onTaskClick}
          />
        ))}
      </div>
    </div>
  );
}
