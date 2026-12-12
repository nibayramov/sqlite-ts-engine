import { createStore } from './createStore';

type ViewModalState =
  | { mode: 'create' }
  | { mode: 'edit'; name: string; sql: string | null }
  | null;

interface UiState {
  showCreateTable: boolean;
  addColumnTarget: string | null;
  showAddRow: boolean;
  viewModalState: ViewModalState;
  schemaSqlTarget: { type: string; name: string } | null;
}

export const uiStore = createStore<UiState>({
  showCreateTable: false,
  addColumnTarget: null,
  showAddRow: false,
  viewModalState: null,
  schemaSqlTarget: null,
});

export function openCreateTableModal(): void {
  uiStore.setState({ showCreateTable: true });
}

export function closeCreateTableModal(): void {
  uiStore.setState({ showCreateTable: false });
}

export function openAddColumnModal(tableName: string): void {
  uiStore.setState({ addColumnTarget: tableName });
}

export function closeAddColumnModal(): void {
  uiStore.setState({ addColumnTarget: null });
}

export function openAddRowModal(): void {
  uiStore.setState({ showAddRow: true });
}

export function closeAddRowModal(): void {
  uiStore.setState({ showAddRow: false });
}

export function openCreateViewModal(): void {
  uiStore.setState({ viewModalState: { mode: 'create' } });
}

export function openEditViewModal(name: string, sql: string | null): void {
  uiStore.setState({ viewModalState: { mode: 'edit', name, sql } });
}

export function closeViewModal(): void {
  uiStore.setState({ viewModalState: null });
}

export function openSchemaSqlModal(type: string, name: string): void {
  uiStore.setState({ schemaSqlTarget: { type, name } });
}

export function closeSchemaSqlModal(): void {
  uiStore.setState({ schemaSqlTarget: null });
}

export function closeAllModals(): void {
  uiStore.setState({
    showCreateTable: false,
    addColumnTarget: null,
    showAddRow: false,
    viewModalState: null,
    schemaSqlTarget: null,
  });
}
