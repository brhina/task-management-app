import { useContext, useState, useEffect, type FormEvent } from 'react';
import { UserContext } from '../../context/UserContext';
import api, { getApiErrorMessage } from '../../utils/axios';
import { apiPaths } from '../../utils/apiPaths';
import Modal from '../../components/common/Modal';
import GoalFormFields from '../../components/goals/GoalFormFields';
import type { GoalTimeframe } from '../../types';

interface CreateGoalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

function CreateGoal({ isOpen, onClose, onCreated }: CreateGoalProps) {
  const { isAdmin } = useContext(UserContext);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [metric, setMetric] = useState('');
  const [targetValue, setTargetValue] = useState<number | ''>('');
  const [timeframe, setTimeframe] = useState<GoalTimeframe>('Quarterly');
  const [category, setCategory] = useState<'Company' | 'Team' | 'Individual'>('Company');
  const [status, setStatus] = useState<string>('On Track');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('Medium');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setObjective('');
      setMetric('');
      setTargetValue('');
      setTimeframe('Quarterly');
      setCategory('Company');
      setStatus('On Track');
      setPriority('Medium');
      setError('');
    }
  }, [isOpen]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Goal title is required');

    try {
      setCreating(true);
      setError('');
      await api.post(apiPaths.GOALS.CREATE, {
        title: title.trim(),
        objective: objective.trim(),
        metric: metric.trim(),
        timeframe,
        category,
        status,
        priority,
        targetValue: targetValue === '' ? undefined : Number(targetValue),
      });
      onCreated?.();
      onClose();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Failed to create goal'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Goal"
      maxWidth="max-w-3xl"
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="create-goal-form"
            disabled={creating || !isAdmin}
            className="btn-primary disabled:opacity-50 min-w-[140px]"
          >
            {creating ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Creating...
              </span>
            ) : (
              'Create Goal'
            )}
          </button>
        </>
      }
    >
      <form id="create-goal-form" onSubmit={handleCreate} className="space-y-4">
        {error && <div className="alert-error">{error}</div>}
        <GoalFormFields
          title={title}
          onTitleChange={setTitle}
          objective={objective}
          onObjectiveChange={setObjective}
          category={category}
          onCategoryChange={setCategory}
          status={status}
          onStatusChange={setStatus}
          priority={priority}
          onPriorityChange={setPriority}
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
          metric={metric}
          onMetricChange={setMetric}
          targetValue={targetValue}
          onTargetValueChange={setTargetValue}
        />
      </form>
    </Modal>
  );
}

export default CreateGoal;
