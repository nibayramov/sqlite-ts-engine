import {
  Check,
  Code2,
  Copy,
  Eye,
  KeyRound,
  ListTree,
  Table2,
  Zap,
} from 'lucide-react';
import { memo, useCallback, useEffect, useState } from 'react';
import type { SchemaItem } from 'sqlite-ts-engine';
import { pushToast } from '../../stores/toastStore';
import { addSqlTab } from '../../stores/workspaceStore';
import { Modal } from '../../ui/Modal';
import { SqlHighlight } from '../../ui/SqlHighlight';

interface SchemaSqlModalProps {
  item: SchemaItem;
  onClose: () => void;
}

function getObjectIcon(type: SchemaItem['type']) {
  switch (type) {
    case 'table':
      return <Table2 size={15} className="shrink-0 text-accent" />;
    case 'view':
      return <Eye size={15} className="shrink-0 text-accent" />;
    case 'index':
      return <ListTree size={15} className="shrink-0 text-accent" />;
    default:
      return <Zap size={15} className="shrink-0 text-accent" />;
  }
}

export const SchemaSqlModal = memo(function SchemaSqlModal({
  item,
  onClose,
}: SchemaSqlModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void item.name;
    setCopied(false);
  }, [item.name]);

  const ddl = item.sql ? `${item.sql.trim().replace(/;+$/, '')};` : null;

  const handleCopy = useCallback(async () => {
    if (!ddl) return;
    try {
      await navigator.clipboard.writeText(ddl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      pushToast('error', 'Could not copy SQL to clipboard.');
    }
  }, [ddl]);

  const handleOpenInSqlTab = useCallback(() => {
    if (!ddl) return;
    addSqlTab(`-- ${item.type.toUpperCase()}: ${item.name}\n${ddl}`);
    onClose();
  }, [ddl, item.type, item.name, onClose]);

  const columns = item.columns ?? [];

  return (
    <Modal
      title={
        <div className="flex min-w-0 items-center gap-2">
          {getObjectIcon(item.type)}
          <span className="truncate font-mono text-[13px]">{item.name}</span>
          <span className="shrink-0 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-text-muted">
            {item.type}
          </span>
        </div>
      }
      size="lg"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3.5 overflow-y-auto p-3.5">
        {/* Metadata pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {item.columns && (
            <span className="meta-pill">
              {item.columns.length} column{item.columns.length === 1 ? '' : 's'}
            </span>
          )}
          {item.rowCount !== undefined && (
            <span className="meta-pill">
              {item.rowCount.toLocaleString()} row
              {item.rowCount === 1 ? '' : 's'}
            </span>
          )}
          {item.tableName && (
            <span className="meta-pill">on {item.tableName}</span>
          )}
          {item.unique && (
            <span className="status-pill border-accent-border bg-accent-soft text-accent">
              UNIQUE
            </span>
          )}
          {item.partialWhere && (
            <span className="status-pill border-warning-border bg-warning-bg text-warning">
              PARTIAL
            </span>
          )}
        </div>

        {/* SQL Definition card */}
        <section className="overflow-hidden rounded-lg border border-border bg-bg">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-bg-elevated px-3 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              SQL Definition
            </span>
            {ddl && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  onClick={() => void handleCopy()}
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
            )}
          </div>
          <pre className="m-0 max-h-64 overflow-auto whitespace-pre-wrap break-words bg-bg-inset px-3.5 py-3 font-mono text-xs leading-relaxed text-text">
            {ddl ? (
              <SqlHighlight sql={ddl} />
            ) : (
              <span className="italic text-text-muted">
                -- System-generated object (no SQL definition)
              </span>
            )}
          </pre>
        </section>

        {/* Columns table for tables & views */}
        {columns.length > 0 && (
          <section className="overflow-hidden rounded-lg border border-border bg-bg">
            <div className="flex items-center justify-between border-b border-border bg-bg-elevated px-3 py-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Columns
              </span>
              <span className="font-mono text-[11px] tabular-nums text-text-muted">
                {columns.length}
              </span>
            </div>
            <div className="max-h-52 overflow-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-border bg-bg-subtle text-left font-sans text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="px-3 py-1.5">Name</th>
                    <th className="px-3 py-1.5">Type</th>
                    <th className="px-3 py-1.5">Constraints</th>
                    <th className="px-3 py-1.5">Default</th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((col) => (
                    <tr
                      key={col.cid}
                      className="border-b border-border-subtle last:border-b-0 hover:bg-bg-hover"
                    >
                      <td className="px-3 py-1.5 text-text">
                        <span className="inline-flex items-center gap-1.5">
                          {col.pk && (
                            <KeyRound
                              size={11}
                              className="shrink-0 text-warning"
                            />
                          )}
                          <span>{col.name}</span>
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-(--syntax-type)">
                        {col.type || 'ANY'}
                      </td>
                      <td className="px-3 py-1.5">
                        <span className="inline-flex items-center gap-1">
                          {col.pk && (
                            <span className="rounded-sm border border-warning-border bg-warning-bg px-1 font-sans text-[10px] font-medium text-warning">
                              PK
                            </span>
                          )}
                          {col.notnull && (
                            <span className="rounded-sm border border-border px-1 font-sans text-[10px] text-text-muted">
                              NOT NULL
                            </span>
                          )}
                          {!col.pk && !col.notnull && (
                            <span className="text-text-subtle">—</span>
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-text-muted">
                        {col.dflt_value ?? (
                          <span className="text-text-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
});
