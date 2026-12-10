/**
 * Small SQLite abstraction shared by the HarmonyOS (relationalStore) adapter
 * and the Node.js test adapter.
 */

export type SqlValue = string | number | null;

export interface DbResult {
  rowCount: number;
  goToFirstRow(): boolean;
  goToNextRow(): boolean;
  getString(columnIndex: number): string;
  getLong(columnIndex: number): number;
  getDouble(columnIndex: number): number;
  isColumnNull(columnIndex: number): boolean;
  close(): void;
}

export interface Database {
  query(sql: string, args?: SqlValue[]): Promise<DbResult>;
  execute(sql: string, args?: SqlValue[]): Promise<void>;
}
