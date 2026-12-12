import { Trash2 } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import type { CellValue, ColumnInfo } from 'sqlite-ts-engine';
import { formatCellPreview } from '../../services/cellCodec';
import { useStore } from '../../stores/createStore';
import { dbStore, deleteRowInDb, editCellInDb } from '../../stores/dbStore';
import { openAddRowModal, openEditViewModal } from '../../stores/uiStore';
import {
  prefetchBrowsePage,
  setBrowsePage,
  setBrowsePageSize,
  setBrowseSearchTerm,
  toggleSortColumn,
  workspaceStore,
} from '../../stores/workspaceStore';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { DataGrid } from './DataGrid';
import { IndexView } from './IndexView';

interface PendingRowDelete {
  tableName: string;
  columns: ColumnInfo[];
  row: CellValue[];
}

const PREVIEW_FIELD_LIMIT = 4;

function resolveBrowseRow(rowIndex: number): PendingRowDelete | null {
  const { browseResult: currentResult, selectedObject: currentObj } =
    workspaceStore.getState();
  const currentItem = dbStore
    .getState()
    .schema.find((s) => s.name === currentObj);
  const pageIdx = currentResult?.rowIndices
    ? currentResult.rowIndices.indexOf(rowIndex)
    : rowIndex;
  const row = pageIdx >= 0 ? currentResult?.values[pageIdx] : undefined;
  if (!currentObj || !currentItem?.columns || !row) return null;
  return { tableName: currentObj, columns: currentItem.columns, row };
}

function getRowPreviewFields(
  columns: ColumnInfo[],
  row: CellValue[],
): { name: string; preview: ReturnType<typeof formatCellPreview> }[] {
  const orderedIndices: number[] = [];
  for (let i = 0; i < columns.length; i++) {
    if (columns[i].pk) orderedIndices.push(i);
  }
  for (
    let i = 0;
    i < columns.length && orderedIndices.length < PREVIEW_FIELD_LIMIT;
    i++
  ) {
    if (!columns[i].pk) orderedIndices.push(i);
  }
  return orderedIndices.slice(0, PREVIEW_FIELD_LIMIT).map((idx) => ({
    name: columns[idx].name,
    preview: formatCellPreview(row[idx] ?? null),
  }));
}

export const BrowseView = memo(function BrowseView() {
  const schema = useStore(dbStore, (s) => s.schema);
  const selectedObject = useStore(workspaceStore, (s) => s.selectedObject);
  const browseResult = useStore(workspaceStore, (s) => s.browseResult);
  const totalRows = useStore(workspaceStore, (s) => s.totalRows);
  const page = useStore(workspaceStore, (s) => s.page);
  const pageSize = useStore(workspaceStore, (s) => s.pageSize);
  const sortColumn = useStore(workspaceStore, (s) => s.sortColumn);
  const sortDirection = useStore(workspaceStore, (s) => s.sortDirection);
  const searchTerm = useStore(workspaceStore, (s) => s.searchTerm);
  const [pendingDelete, setPendingDelete] = useState<PendingRowDelete | null>(
    null,
  );

  useEffect(() => {
    void selectedObject;
    setPendingDelete(null);
  }, [selectedObject]);

  const selectedSchemaItem = useMemo(
    () => schema.find((s) => s.name === selectedObject),
    [schema, selectedObject],
  );
  const isSelectedEditableTable = selectedSchemaItem?.type === 'table';

  const handleEditCell = useCallback(
    (rowIndex: number, colIndex: number, newValue: CellValue) => {
      const target = resolveBrowseRow(rowIndex);
      if (!target) return;
      return editCellInDb({ ...target, colIndex, newValue });
    },
    [],
  );

  const handleRequestDeleteRow = useCallback((rowIndex: number) => {
    const target = resolveBrowseRow(rowIndex);
    if (!target) return;
    setPendingDelete(target);
  }, []);

  const handleConfirmDeleteRow = useCallback(async () => {
    if (!pendingDelete) return;
    await deleteRowInDb(pendingDelete);
    setPendingDelete(null);
  }, [pendingDelete]);

  const handleCancelDeleteRow = useCallback(() => {
    setPendingDelete(null);
  }, []);

  const handleEditViewSql = useMemo(() => {
    if (selectedSchemaItem?.type !== 'view') return undefined;
    const { name, sql } = selectedSchemaItem;
    return () => openEditViewModal(name, sql);
  }, [selectedSchemaItem]);

  const deletePreviewFields = useMemo(
    () =>
      pendingDelete
        ? getRowPreviewFields(pendingDelete.columns, pendingDelete.row)
        : [],
    [pendingDelete],
  );

  if (selectedSchemaItem?.type === 'index') {
    return <IndexView item={selectedSchemaItem} />;
  }

  return (
    <>
      <DataGrid
        result={browseResult}
        exportBaseName={selectedObject ?? 'table'}
        editable={isSelectedEditableTable}
        columnsMeta={selectedSchemaItem?.columns}
        onEditCell={handleEditCell}
        onDeleteRow={handleRequestDeleteRow}
        onAddRowClick={openAddRowModal}
        onEditViewSql={handleEditViewSql}
        totalRows={totalRows}
        page={page}
        pageSize={pageSize}
        onPageChange={setBrowsePage}
        onPrefetchPage={prefetchBrowsePage}
        onPageSizeChange={setBrowsePageSize}
        sortColumn={sortColumn}
        sortDirection={sortDirection}
        onSortChange={toggleSortColumn}
        searchTerm={searchTerm}
        onSearchChange={setBrowseSearchTerm}
      />

      {pendingDelete && (
        <ConfirmDialog
          title={
            <>
              <Trash2 size={15} className="text-danger" />
              <span>Delete row</span>
            </>
          }
          description={
            <>
              Are you sure you want to delete this row from{' '}
              <code>{pendingDelete.tableName}</code>? This action cannot be
              undone.
            </>
          }
          details={
            deletePreviewFields.length > 0 ? (
              <div className="flex flex-col gap-1 rounded-md border border-border bg-bg-inset px-2.5 py-2 font-mono text-[11px]">
                {deletePreviewFields.map(({ name, preview }) => (
                  <div
                    key={name}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="shrink-0 text-text-muted">{name}</span>
                    <span className="truncate text-text">
                      {preview.kind === 'null' ? (
                        <span className="rounded bg-cell-null-bg px-1 py-0.5 text-[10px] text-text-muted">
                          NULL
                        </span>
                      ) : (
                        preview.text
                      )}
                    </span>
                  </div>
                ))}
                {pendingDelete.columns.length > PREVIEW_FIELD_LIMIT && (
                  <div className="pt-0.5 font-sans text-[11px] text-text-subtle">
                    +{pendingDelete.columns.length - PREVIEW_FIELD_LIMIT} more
                    column
                    {pendingDelete.columns.length - PREVIEW_FIELD_LIMIT === 1
                      ? ''
                      : 's'}
                  </div>
                )}
              </div>
            ) : undefined
          }
          confirmLabel="Delete Row"
          confirmingLabel="Deleting..."
          onConfirm={handleConfirmDeleteRow}
          onCancel={handleCancelDeleteRow}
        />
      )}
    </>
  );
});
