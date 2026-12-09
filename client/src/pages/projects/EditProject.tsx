import { useNavigate, useParams } from 'react-router-dom';
import ProjectFormModal from '../../components/projects/ProjectFormModal';
import Projects from './Projects';

export interface EditProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string | null;
  onUpdated?: () => void;
}

export function EditProjectModal({
  isOpen,
  onClose,
  projectId,
  onUpdated,
}: EditProjectModalProps) {
  return (
    <ProjectFormModal
      mode="edit"
      isOpen={isOpen}
      onClose={onClose}
      projectId={projectId}
      onSaved={onUpdated}
    />
  );
}

function EditProject() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  return (
    <Projects
      initialEditingProjectId={id || null}
      onModalClose={() => navigate('/projects')}
    />
  );
}

export default EditProject;
