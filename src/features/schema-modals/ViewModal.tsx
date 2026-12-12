import { Check, Code2, Copy, Eye } from 'lucide-react';
import { memo, useCallback, useEffect, useState } from 'react';
import { extractSelectFromViewSql } from '../../services/sqlBuilder';
import { useStore } from '../../stores/createStore';
import { dbStore, saveViewInDb } from '../../stores/dbStore';
import { pushToast } from '../../stores/toastStore';
import {
  openQuickQuery,
  reconcileSelectedObject,
} from '../../stores/workspaceStore';
import { Modal } from '../../ui/Modal';
import { SqlCodeEditor } from '../sql-workbench/SqlCodeEditor';

interface ViewModalProps {
  mode: 'create' | 'edit';
  initialName?: string;
  initialFullSql?: string | null;
  defaultTable?: string;
  onClose: () => void;
}

export const ViewModal = memo(function ViewModal({
  mode,
  initialName = '',
  initialFullSql,
  defaultTable,
  onClose,
}: ViewModalProps) {
  const schema = useStore(dbStore, (s) => s.schema);
  const [viewName, setViewName] = useState(initialName);
  const [selectSql, setSelectSql] = useState(() => {
    if (mode === 'edit') return extractSelectFromViewSql(initialFullSql);
    return defaultTable
      ? `SELECT *\nFROM "${defaultTable}"\nLIMIT 100`
      : 'SELECT 1 AS example';
  });
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void initialName;
    setCopied(false);
  }, [initialName]);

  const submitView = useCallback(async () => {
    const trimmedName = viewName.trim();
    const trimmedSql = selectSql.trim();
    if (!trimmedName) {
      setError('View name is required.');
      return;
    }
    if (!trimmedSql) {
      setError('SELECT query is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const nextSchema = await saveViewInDb({
        mode,
        previousName: mode === 'edit' ? initialName : undefined,
        name: trimmedName,
        selectSql: trimmedSql,
      });
      reconcileSelectedObject(nextSchema, trimmedName);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save view.');
      setSubmitting(false);
    }
  }, [viewName, selectSql, mode, initialName, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitView();
  };

  const handleCopySql = useCallback(async () => {
    const trimmedName = viewName.trim() || initialName || 'view_name';
    const trimmedSql = selectSql.trim().replace(/;+\s*$/, '');
    const fullSql = `CREATE VIEW "${trimmedName.replace(/"/g, '""')}" AS\n${trimmedSql};`;
    try {
      await navigator.clipboard.writeText(fullSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      pushToast('error', 'Could not copy SQL to clipboard.');
    }
  }, [viewName, initialName, selectSql]);

  const handleOpenInSqlTab = useCallback(() => {
    openQuickQuery(`${selectSql.trim().replace(/;+\s*$/, '')};`);
    onClose();
  }, [selectSql, onClose]);

  const handleEditorRun = useCallback(() => {
    void submitView();
  }, [submitView]);

  return (
    <Modal
      title={
        mode === 'edit' ? (
          <div className="flex min-w-0 items-center gap-2">
            <Eye size={15} className="shrink-0 text-accent" />
            <span className="truncate font-mono text-[13px]">
              {initialName}
            </span>
            <span className="shrink-0 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-text-muted">
              VIEW
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Eye size={15} className="shrink-0 text-accent" />
            <span>Create New View</span>
          </div>
        )
      }
      size="lg"
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3.5 overflow-y-auto p-3.5"
      >
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="view-name-input"
            className="text-xs font-medium text-text"
          >
            View Name
          </label>
          <input
            id="view-name-input"
            type="text"
            className="form-input"
            placeholder="e.g. v_active_orders"
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
        </div>

        <section className="overflow-hidden rounded-lg border border-border bg-bg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg-elevated px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                SELECT Query Definition
              </span>
              <span className="truncate font-mono text-[11px] text-text-subtle">
                CREATE VIEW &quot;{viewName.trim() || 'name'}&quot; AS ...
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                className="btn-secondary btn-xs"
                onClick={() => void handleCopySql()}
              >
                {copied ? (
                  <Check size={12} className="text-success" />
                ) : (
                  <Copy size={12} />
                )}
                <span>{copied ? 'Copied' : 'Copy SQL'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary btn-xs"
                onClick={handleOpenInSqlTab}
              >
                <Code2 size={12} />
                <span>Open in SQL Tab</span>
              </button>
            </div>
          </div>

          <div className="bg-bg-inset px-1">
            <SqlCodeEditor
              value={selectSql}
              schema={schema}
              onChange={setSelectSql}
              onRun={handleEditorRun}
              placeholder="SELECT ..."
            />
          </div>
        </section>

        {error && (
          <div className="rounded-md bg-danger-bg px-2.5 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-0.5">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary btn-sm"
            disabled={submitting}
          >
            {submitting
              ? 'Saving...'
              : mode === 'edit'
                ? 'Save View'
                : 'Create View'}
          </button>
        </div>
      </form>
    </Modal>
  );
});
