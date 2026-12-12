import { useState } from 'react';
import { CheckCircle2, Flag, PencilLine, Trash2, X } from 'lucide-react';
import type { DocFeedbackItem, DocPage, ProjectRepo, VersionedDocSnapshot } from '../types/docs';
import { validateFeedbackSubmission } from '../utils/docUtils';

interface DocFeedbackModalProps {
  open: boolean;
  onClose: () => void;
  project: ProjectRepo;
  doc: DocPage;
  snapshot: VersionedDocSnapshot;
  existingFeedback: DocFeedbackItem[];
  onSubmitFeedback: (item: Omit<DocFeedbackItem, 'id' | 'createdAt'>) => void;
  onDeleteFeedback: (id: string) => void;
}

export function DocFeedbackModal({
  open,
  onClose,
  project,
  doc,
  snapshot,
  existingFeedback,
  onSubmitFeedback,
  onDeleteFeedback,
}: DocFeedbackModalProps) {
  const [kind, setKind] = useState<'suggest-edit' | 'report-issue'>('suggest-edit');
  const [sectionHeading, setSectionHeading] = useState<string>('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<{ title?: string; details?: string }>({});
  const [submittedBanner, setSubmittedBanner] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateFeedbackSubmission({ title, details });
    if (!validation.valid) {
      setErrors(validation.errors);
      setSubmittedBanner(false);
      return;
    }

    onSubmitFeedback({
      docId: doc.id,
      projectId: project.id,
      version: snapshot.version,
      kind,
      sectionHeading: sectionHeading || undefined,
      title: title.trim(),
      details: details.trim(),
    });
    setTitle('');
    setDetails('');
    setSectionHeading('');
    setErrors({});
    setSubmittedBanner(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Suggest edit or report documentation issue"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[28px] glass-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200/60 dark:border-white/10 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Documentation Feedback
            </h2>
            <p className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
              {project.name} · {snapshot.version} · {doc.path}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
          {submittedBanner && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                Feedback logged for <span className="font-mono">{doc.title}</span> ({snapshot.version}).
              </span>
            </div>
          )}

          {/* Feedback Type Toggle */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Feedback Type
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setKind('suggest-edit')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-full border m3-interactive ${
                  kind === 'suggest-edit'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-700 dark:text-slate-300'
                }`}
              >
                <PencilLine className="w-3.5 h-3.5" />
                Suggest Edit
              </button>
              <button
                type="button"
                onClick={() => setKind('report-issue')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-full border m3-interactive ${
                  kind === 'report-issue'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-700 dark:text-slate-300'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                Report Issue
              </button>
            </div>
          </div>

          {/* Optional Section Context */}
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-section-select"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Section (optional)
            </label>
            <select
              id="feedback-section-select"
              value={sectionHeading}
              onChange={(e) => setSectionHeading(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100"
            >
              <option value="">Entire page ({doc.title})</option>
              {snapshot.sections.map((sec) => (
                <option key={sec.id} value={sec.heading}>
                  {sec.heading}
                </option>
              ))}
            </select>
          </div>

          {/* Summary Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-title-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Summary
            </label>
            <input
              id="feedback-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder={
                kind === 'suggest-edit'
                  ? 'e.g. Clarify default drain_window value in YAML manifest'
                  : 'e.g. Broken cross-reference or outdated code example'
              }
              aria-invalid={Boolean(errors.title)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {errors.title && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                {errors.title}
              </p>
            )}
          </div>

          {/* Details Textarea */}
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-details-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              {kind === 'suggest-edit' ? 'Proposed Revision' : 'Issue Details'}
            </label>
            <textarea
              id="feedback-details-input"
              rows={4}
              value={details}
              onChange={(e) => {
                setDetails(e.target.value);
                if (errors.details) setErrors((prev) => ({ ...prev, details: undefined }));
              }}
              placeholder={
                kind === 'suggest-edit'
                  ? 'Provide the exact wording, parameter type, or snippet correction...'
                  : 'Explain what is inaccurate, unclear, or failing to run...'
              }
              aria-invalid={Boolean(errors.details)}
              className="w-full p-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {errors.details && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                {errors.details}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive"
            >
              {kind === 'suggest-edit' ? 'Submit Suggested Edit' : 'Submit Issue Report'}
            </button>
          </div>
        </form>

        {/* Submitted Feedback for Active Page */}
        {existingFeedback.length > 0 && (
          <div className="px-6 py-4 border-t border-slate-200/60 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.02] space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Submitted Feedback for This Page ({existingFeedback.length})
            </h3>
            <ul className="space-y-2.5">
              {existingFeedback.map((entry) => (
                <li
                  key={entry.id}
                  className="p-3.5 rounded-2xl glass-inset flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {entry.kind === 'suggest-edit' ? 'Suggested Edit' : 'Issue Report'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{entry.version}</span>
                      {entry.sectionHeading && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{entry.sectionHeading}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{entry.createdAt}</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {entry.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{entry.details}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteFeedback(entry.id)}
                    aria-label={`Remove feedback '${entry.title}'`}
                    className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
