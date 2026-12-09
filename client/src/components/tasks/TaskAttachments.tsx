import { useState, type ChangeEvent } from 'react';
import api from '../../utils/axios';
import { apiPaths, BASE_URL } from '../../utils/apiPaths';
import type { Task, TaskAttachment } from '../../types';
import { Paperclip, Trash2, Eye, X } from 'lucide-react';
import ConfirmModal from '../common/ConfirmModal';

interface Props {
  task: Task;
  onUpdated: () => void;
  canDelete?: boolean;
  canUpload?: boolean;
}

function resolveUrl(url: string) {
  if (url.startsWith('http')) return url;
  return `${BASE_URL}${url}`;
}

function isAttachmentObj(a: string | TaskAttachment): a is TaskAttachment {
  return typeof a === 'object' && a !== null && 'url' in a;
}

export default function TaskAttachments({ task, onUpdated, canDelete = false, canUpload = true }: Props) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<TaskAttachment | null>(null);

  const attachments = (task.attachments || [])
    .map((a) =>
      isAttachmentObj(a)
        ? a
        : ({
            _id: a,
            url: a,
            name: a.split('/').pop() || a,
            mimeType: 'application/octet-stream',
            size: 0,
            uploadedBy: '',
            uploadedAt: '',
          } as TaskAttachment),
    );

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const form = new FormData();
      form.append('file', file);
      await api.post(
        apiPaths.TASKS.ATTACHMENTS.replace(':id', task._id),
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      onUpdated();
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    attachmentId: string;
    loading: boolean;
  }>({
    isOpen: false,
    attachmentId: '',
    loading: false,
  });

  const handleDelete = (attachmentId: string) => {
    setDeleteModal({ isOpen: true, attachmentId, loading: false });
  };

  const confirmDeleteAttachment = async () => {
    if (!deleteModal.attachmentId) return;
    setDeleteModal((prev) => ({ ...prev, loading: true }));
    try {
      await api.delete(
        apiPaths.TASKS.DELETE_ATTACHMENT.replace(':id', task._id).replace(
          ':attachmentId',
          deleteModal.attachmentId,
        ),
      );
      onUpdated();
    } catch (err) {
      console.error(err);
    } finally {
      setDeleteModal({ isOpen: false, attachmentId: '', loading: false });
    }
  };

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-primary" /> Attachments ({attachments.length})
        </h3>
        {canUpload && (
          <label className="btn-secondary text-xs cursor-pointer">
            {uploading ? 'Uploading…' : 'Upload File'}
            <input
              type="file"
              className="hidden"
              onChange={handleUpload}
              disabled={uploading}
            />
          </label>
        )}
      </div>

      <ul className="space-y-2">
        {attachments.length === 0 && (
          <li className="text-xs text-slate-400 italic py-2">No files attached yet.</li>
        )}
        {attachments.map((a) => (
          <li
            key={a._id}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200/80 text-xs sm:text-sm text-slate-700"
          >
            <span className="truncate font-medium">{a.name}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPreview(a)}
                className="p-1.5 rounded-lg text-primary hover:bg-primary-light transition-colors"
                title="Preview"
              >
                <Eye className="w-4 h-4" />
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => handleDelete(a._id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Remove"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {preview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 shadow-2xl rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-auto p-4 sm:p-5 relative">
            <button
              type="button"
              className="absolute top-3.5 right-3.5 p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              onClick={() => setPreview(null)}
            >
              <X className="w-5 h-5" />
            </button>
            <h4 className="text-sm font-bold text-slate-800 mb-3 pr-8 truncate">{preview.name}</h4>
            {preview.mimeType.startsWith('image/') ? (
              <img
                src={resolveUrl(preview.url)}
                alt={preview.name}
                className="max-w-full rounded-xl border border-gray-200"
              />
            ) : preview.mimeType === 'application/pdf' ? (
              <iframe
                src={resolveUrl(preview.url)}
                title={preview.name}
                className="w-full h-[70vh] rounded-xl border border-gray-200 bg-white"
              />
            ) : (
              <a
                href={resolveUrl(preview.url)}
                target="_blank"
                rel="noreferrer"
                className="btn-primary text-xs inline-flex"
              >
                Download / Open File
              </a>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, attachmentId: '', loading: false })}
        onConfirm={confirmDeleteAttachment}
        title="Delete Attachment"
        message="Are you sure you want to remove this file attachment?"
        loading={deleteModal.loading}
      />
    </div>
  );
}
