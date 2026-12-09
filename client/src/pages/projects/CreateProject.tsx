import ProjectFormModal from '../../components/projects/ProjectFormModal';

interface CreateProjectProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

function CreateProject({ isOpen, onClose, onCreated }: CreateProjectProps) {
  return (
    <ProjectFormModal
      mode="create"
      isOpen={isOpen}
      onClose={onClose}
      onSaved={onCreated}
    />
  );
}

export default CreateProject;
