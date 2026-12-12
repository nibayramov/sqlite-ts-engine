import {
  ChevronDown,
  ChevronRight,
  Code2,
  Columns3,
  Eye,
  KeyRound,
  ListTree,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { SchemaItem } from 'sqlite-ts-engine';
import { useStore } from '../../stores/createStore';
import { dbStore, dropSchemaObject } from '../../stores/dbStore';
import {
  openAddColumnModal,
  openCreateTableModal,
  openCreateViewModal,
  openEditViewModal,
  openSchemaSqlModal,
} from '../../stores/uiStore';
import {
  reconcileSelectedObject,
  selectSchemaObject,
  workspaceStore,
} from '../../stores/workspaceStore';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { SqlHighlight } from '../../ui/SqlHighlight';
import { Tooltip } from '../../ui/Tooltip';

const TABLE_ICON = <Table2 size={14} />;
const VIEW_ICON = <Eye size={14} />;
const INDEX_ICON = <ListTree size={14} />;
const TRIGGER_ICON = <Zap size={14} />;

type DroppableKind = 'table' | 'view' | 'index';

interface PendingDrop {
  kind: DroppableKind;
  name: string;
  rowCount?: number;
}

const DROP_LABELS: Record<DroppableKind, string> = {
  table: 'Drop Table',
  view: 'Drop View',
  index: 'Drop Index',
};

function buildItemSubtitle(item: SchemaItem): string {
  const parts: string[] = [];
  if (item.type === 'table') {
    if (item.columns) {
      parts.push(
        `${item.columns.length} column${item.columns.length === 1 ? '' : 's'}`,
      );
    }
    if (item.rowCount !== undefined) {
      parts.push(
        `${item.rowCount.toLocaleString()} row${item.rowCount === 1 ? '' : 's'}`,
      );
    }
  } else if (item.type === 'view') {
    parts.push('View');
    if (item.columns) {
      parts.push(
        `${item.columns.length} column${item.columns.length === 1 ? '' : 's'}`,
      );
    }
  } else if (item.type === 'index') {
    parts.push(item.unique ? 'Unique index' : 'Index');
    if (item.tableName) parts.push(`on ${item.tableName}`);
  } else if (item.type === 'trigger') {
    parts.push('Trigger');
    if (item.tableName) parts.push(`on ${item.tableName}`);
  }
  return parts.join(' · ');
}

interface SchemaItemRowProps {
  item: SchemaItem;
  icon: React.ReactNode;
  browsable: boolean;
  sectionKind: DroppableKind | 'other';
  isSelected: boolean;
  isExpanded: boolean;
  onToggleExpand: (name: string) => void;
  onRequestDrop: (pending: PendingDrop) => void;
}

const SchemaItemRow = memo(function SchemaItemRow({
  item,
  icon,
  browsable,
  sectionKind,
  isSelected,
  isExpanded,
  onToggleExpand,
  onRequestDrop,
}: SchemaItemRowProps) {
  const hasColumns = Boolean(item.columns && item.columns.length > 0);
  const hasIndexDetails =
    item.type === 'index' &&
    Boolean(
      item.tableName || (item.indexColumns && item.indexColumns.length > 0),
    );
  const isExpandable = hasColumns || hasIndexDetails;
  const subtitle = buildItemSubtitle(item);

  return (
    <li>
      <div
        className={`group flex h-7 items-center justify-between gap-1.5 border-l-2 pl-1.5 pr-2.5 transition-colors ${
          isSelected
            ? 'border-l-accent bg-accent-soft font-medium text-text'
            : 'border-l-transparent text-text hover:bg-bg-hover'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {isExpandable ? (
            <button
              type="button"
              className="icon-btn-tiny"
              onClick={() => onToggleExpand(item.name)}
              aria-label={`Toggle details for ${item.name}`}
            >
              {isExpanded ? (
                <ChevronDown size={13} />
              ) : (
                <ChevronRight size={13} />
              )}
            </button>
          ) : (
            <span className="w-4.25 shrink-0" />
          )}
          <Tooltip
            side="right"
            rich
            delayMs={450}
            maxWidth={280}
            content={
              <div className="flex flex-col gap-0.5">
                <span className="break-all font-mono text-[11px] font-semibold text-text">
                  {item.name}
                </span>
                {subtitle && (
                  <span className="text-[11px] text-text-muted">
                    {subtitle}
                  </span>
                )}
              </div>
            }
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-inherit"
              onClick={() => {
                if (browsable) {
                  selectSchemaObject(item.name);
                } else {
                  openSchemaSqlModal(item.type, item.name);
                }
              }}
            >
              <span
                className={`inline-flex shrink-0 ${isSelected ? 'text-accent' : 'text-text-muted'}`}
              >
                {icon}
              </span>
              <span className="truncate font-mono text-xs">{item.name}</span>
            </button>
          </Tooltip>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {sectionKind === 'table' && (
            <div className="hidden items-center gap-0.5 group-hover:inline-flex">
              <Tooltip content="View SQL definition" side="top">
                <button
                  type="button"
                  className="icon-btn-tiny"
                  aria-label={`View SQL definition for ${item.name}`}
                  onClick={() => openSchemaSqlModal(item.type, item.name)}
                >
                  <Code2 size={12} />
                </button>
              </Tooltip>
              <Tooltip content={`Add column to ${item.name}`} side="top">
                <button
                  type="button"
                  className="icon-btn-tiny"
                  aria-label={`Add column to ${item.name}`}
                  onClick={() => openAddColumnModal(item.name)}
                >
                  <Columns3 size={12} />
                </button>
              </Tooltip>
              <Tooltip content={`Drop table ${item.name}`} side="top">
                <button
                  type="button"
                  className="icon-btn-tiny hover:bg-danger-bg hover:text-danger"
                  aria-label={`Drop table ${item.name}`}
                  onClick={() =>
                    onRequestDrop({
                      kind: 'table',
                      name: item.name,
                      rowCount: item.rowCount,
                    })
                  }
                >
                  <Trash2 size={12} />
                </button>
              </Tooltip>
            </div>
          )}
          {sectionKind === 'view' && (
            <div className="hidden items-center gap-0.5 group-hover:inline-flex">
              <Tooltip content="View / edit SQL" side="top">
                <button
                  type="button"
                  className="icon-btn-tiny"
                  aria-label={`View / edit SQL for ${item.name}`}
                  onClick={() => openEditViewModal(item.name, item.sql)}
                >
                  <Code2 size={12} />
                </button>
              </Tooltip>
              <Tooltip content={`Drop view ${item.name}`} side="top">
                <button
                  type="button"
                  className="icon-btn-tiny hover:bg-danger-bg hover:text-danger"
                  aria-label={`Drop view ${item.name}`}
                  onClick={() =>
                    onRequestDrop({ kind: 'view', name: item.name })
                  }
                >
                  <Trash2 size={12} />
                </button>
              </Tooltip>
            </div>
          )}
          {sectionKind === 'index' && (
            <>
              <div className="hidden items-center gap-0.5 group-hover:inline-flex">
                <Tooltip content="View SQL definition" side="top">
                  <button
                    type="button"
                    className="icon-btn-tiny"
                    aria-label={`View SQL definition for ${item.name}`}
                    onClick={() => openSchemaSqlModal(item.type, item.name)}
                  >
                    <Code2 size={12} />
                  </button>
                </Tooltip>
                <Tooltip content={`Drop index ${item.name}`} side="top">
                  <button
                    type="button"
                    className="icon-btn-tiny hover:bg-danger-bg hover:text-danger"
                    aria-label={`Drop index ${item.name}`}
                    onClick={() =>
                      onRequestDrop({ kind: 'index', name: item.name })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </Tooltip>
              </div>
              {item.unique && (
                <Tooltip content="Unique index" side="top">
                  <span className="rounded-sm border border-accent-border bg-accent-soft px-1 font-mono text-[10px] leading-tight text-accent group-hover:hidden">
                    UQ
                  </span>
                </Tooltip>
              )}
            </>
          )}
          {sectionKind === 'other' && (
            <div className="hidden items-center gap-0.5 group-hover:inline-flex">
              <Tooltip content="View SQL definition" side="top">
                <button
                  type="button"
                  className="icon-btn-tiny"
                  aria-label={`View SQL definition for ${item.name}`}
                  onClick={() => openSchemaSqlModal(item.type, item.name)}
                >
                  <Code2 size={12} />
                </button>
              </Tooltip>
            </div>
          )}
          {item.rowCount !== undefined && (
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-muted">
              {item.rowCount.toLocaleString()}
            </span>
          )}
        </div>
      </div>

      {isExpanded && item.columns && (
        <ul className="m-0 ml-3.5 list-none border-l border-border pl-5">
          {item.columns.map((col) => (
            <li
              key={col.cid}
              className="flex items-center justify-between gap-1.5 px-2 py-0.5 text-[11px]"
            >
              <span className="flex items-center gap-1 truncate font-mono text-text">
                {col.pk && (
                  <KeyRound size={11} className="shrink-0 text-warning" />
                )}
                {col.name}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <span className="font-mono text-[11px] text-text-muted">
                  {col.type || 'ANY'}
                </span>
                {col.notnull && (
                  <span className="rounded-sm border border-border px-1 text-[11px] leading-tight text-text-muted">
                    NN
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isExpanded && hasIndexDetails && (
        <ul className="m-0 ml-3.5 list-none border-l border-border pl-5">
          {item.tableName && (
            <li className="flex items-center justify-between gap-1.5 px-2 py-0.5 text-[11px]">
              <Tooltip content={`Jump to table ${item.tableName}`} side="right">
                <button
                  type="button"
                  className="flex min-w-0 cursor-pointer items-center gap-1 truncate border-0 bg-transparent p-0 font-mono text-[11px] text-accent hover:underline"
                  onClick={() => {
                    const tableName = item.tableName;
                    if (!tableName) return;
                    const key = tableName.toLowerCase();
                    const canonical = dbStore
                      .getState()
                      .schema.find(
                        (s) =>
                          s.type === 'table' && s.name.toLowerCase() === key,
                      )?.name;
                    selectSchemaObject(canonical ?? tableName);
                  }}
                >
                  <Table2 size={11} className="shrink-0" />
                  <span className="truncate">{item.tableName}</span>
                </button>
              </Tooltip>
              <span className="shrink-0 font-sans text-[10px] uppercase tracking-wide text-text-muted">
                table
              </span>
            </li>
          )}
          {item.indexColumns?.map((col) => (
            <li
              key={`${col.name}-${col.order ?? ''}-${col.isExpression ? 'expr' : 'col'}`}
              className="flex items-center justify-between gap-1.5 px-2 py-0.5 text-[11px]"
            >
              <span className="truncate font-mono text-text">{col.name}</span>
              <span className="flex shrink-0 items-center gap-1">
                {col.order === 'DESC' && (
                  <span className="rounded-sm border border-warning-border bg-warning-bg px-1 font-mono text-[10px] leading-tight text-warning">
                    DESC
                  </span>
                )}
                {col.isExpression && (
                  <span className="rounded-sm border border-border px-1 text-[10px] leading-tight text-text-muted">
                    EXPR
                  </span>
                )}
              </span>
            </li>
          ))}
          {item.partialWhere && (
            <Tooltip
              side="right"
              rich
              maxWidth={340}
              content={
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    Partial Index Filter
                  </span>
                  <div className="rounded border border-border bg-bg-inset px-2 py-1 text-[11px] leading-snug">
                    <SqlHighlight sql={`WHERE ${item.partialWhere}`} />
                  </div>
                </div>
              }
            >
              <li className="truncate px-2 py-0.5 font-mono text-[10px] text-warning">
                WHERE {item.partialWhere}
              </li>
            </Tooltip>
          )}
        </ul>
      )}
    </li>
  );
});

export const Sidebar = memo(function Sidebar() {
  const schema = useStore(dbStore, (s) => s.schema);
  const selectedObject = useStore(workspaceStore, (s) => s.selectedObject);

  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {},
  );
  const [pendingDrop, setPendingDrop] = useState<PendingDrop | null>(null);
  const [filterText, setFilterText] = useState('');
  const deferredFilter = useDeferredValue(filterText);

  const { tables, views, indexes, triggers, totalMatches } = useMemo(() => {
    const q = deferredFilter.trim().toLowerCase();
    const t: SchemaItem[] = [];
    const v: SchemaItem[] = [];
    const idx: SchemaItem[] = [];
    const tr: SchemaItem[] = [];

    for (let i = 0; i < schema.length; i++) {
      const item = schema[i];
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.tableName?.toLowerCase().includes(q) &&
        !item.columns?.some((c) => c.name.toLowerCase().includes(q)) &&
        !item.indexColumns?.some((c) => c.name.toLowerCase().includes(q))
      ) {
        continue;
      }
      if (item.type === 'table') t.push(item);
      else if (item.type === 'view') v.push(item);
      else if (item.type === 'index') idx.push(item);
      else if (item.type === 'trigger') tr.push(item);
    }

    return {
      tables: t,
      views: v,
      indexes: idx,
      triggers: tr,
      totalMatches: t.length + v.length + idx.length + tr.length,
    };
  }, [schema, deferredFilter]);

  const handleToggleExpand = useCallback((name: string) => {
    setExpandedItems((prev) => ({ ...prev, [name]: !prev[name] }));
  }, []);

  const handleConfirmDrop = useCallback(async () => {
    if (!pendingDrop) return;
    const { kind, name } = pendingDrop;
    const nextSchema = await dropSchemaObject(kind, name);
    setPendingDrop(null);
    if (nextSchema) {
      reconcileSelectedObject(nextSchema);
    }
  }, [pendingDrop]);

  const handleCancelDrop = useCallback(() => {
    setPendingDrop(null);
  }, []);

  const renderSection = (
    title: string,
    items: SchemaItem[],
    icon: React.ReactNode,
    browsable: boolean,
    sectionKind: DroppableKind | 'other',
  ) => {
    if (items.length === 0) return null;

    return (
      <div className="mb-3">
        <div className="flex items-center justify-between px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          <span>{title}</span>
          <span className="rounded-full border border-border bg-bg px-1.5 font-mono text-[11px] tabular-nums text-text-muted">
            {items.length}
          </span>
        </div>
        <ul className="m-0 list-none p-0">
          {items.map((item) => (
            <SchemaItemRow
              key={`${item.type}-${item.name}`}
              item={item}
              icon={icon}
              browsable={browsable}
              sectionKind={sectionKind}
              isSelected={selectedObject === item.name}
              isExpanded={Boolean(expandedItems[item.name])}
              onToggleExpand={handleToggleExpand}
              onRequestDrop={setPendingDrop}
            />
          ))}
        </ul>
      </div>
    );
  };

  return (
    <aside className="flex min-h-0 w-65 shrink-0 flex-col border-r border-border bg-bg-elevated">
      <div className="flex items-center justify-between gap-1.5 border-b border-border px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          Schema
        </span>
        <div className="flex items-center gap-1">
          <Tooltip content="Create a new table" side="bottom">
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={openCreateTableModal}
            >
              <Plus size={12} />
              Table
            </button>
          </Tooltip>
          <Tooltip content="Create a new view" side="bottom">
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={openCreateViewModal}
            >
              <Plus size={12} />
              View
            </button>
          </Tooltip>
        </div>
      </div>

      {schema.length > 0 && (
        <div className="border-b border-border px-2.5 py-2">
          <div className="flex w-full items-center gap-1.5 rounded-md border border-border bg-bg px-2 py-1">
            <Search size={13} className="shrink-0 text-text-muted" />
            <input
              type="text"
              className="min-w-0 w-full border-0 bg-transparent text-xs text-text outline-none"
              placeholder="Filter tables, indexes & columns..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
            {filterText && (
              <button
                type="button"
                className="icon-btn-tiny"
                onClick={() => setFilterText('')}
                aria-label="Clear schema filter"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-2">
        {schema.length === 0 ? (
          <div className="px-3 py-4 text-xs text-text-muted">
            No tables yet. Click <strong>+ Table</strong> to create one.
          </div>
        ) : totalMatches === 0 ? (
          <div className="px-3 py-4 text-xs text-text-muted">
            No matching schema objects.
          </div>
        ) : (
          <>
            {renderSection('Tables', tables, TABLE_ICON, true, 'table')}
            {renderSection('Views', views, VIEW_ICON, true, 'view')}
            {renderSection('Indexes', indexes, INDEX_ICON, true, 'index')}
            {renderSection('Triggers', triggers, TRIGGER_ICON, false, 'other')}
          </>
        )}
      </div>

      {pendingDrop && (
        <ConfirmDialog
          title={
            <>
              <Trash2 size={15} className="text-danger" />
              <span>Drop {pendingDrop.kind}</span>
            </>
          }
          description={
            pendingDrop.kind === 'table' ? (
              <>
                Are you sure you want to drop table{' '}
                <code>{pendingDrop.name}</code>?{' '}
                {pendingDrop.rowCount !== undefined
                  ? `All ${pendingDrop.rowCount.toLocaleString()} row${pendingDrop.rowCount === 1 ? '' : 's'} in this table will be permanently deleted.`
                  : 'All rows in this table will be permanently deleted.'}
              </>
            ) : (
              <>
                Are you sure you want to drop {pendingDrop.kind}{' '}
                <code>{pendingDrop.name}</code>? This action cannot be undone.
              </>
            )
          }
          confirmLabel={DROP_LABELS[pendingDrop.kind]}
          confirmingLabel="Dropping..."
          onConfirm={handleConfirmDrop}
          onCancel={handleCancelDrop}
        />
      )}
    </aside>
  );
});
