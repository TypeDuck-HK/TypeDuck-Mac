import { DatabaseSync } from 'node:sqlite';
import { Database, DbResult, SqlValue } from '../entry/src/main/ets/core/Database';

class NodeResult implements DbResult {
  rowCount: number;
  private rows: SqlValue[][];
  private index: number = -1;

  constructor(rows: SqlValue[][]) {
    this.rows = rows;
    this.rowCount = rows.length;
  }

  goToFirstRow(): boolean {
    if (this.rows.length === 0) {
      return false;
    }
    this.index = 0;
    return true;
  }

  goToNextRow(): boolean {
    if (this.index + 1 >= this.rows.length) {
      return false;
    }
    this.index++;
    return true;
  }

  getString(columnIndex: number): string {
    const value = this.rows[this.index][columnIndex];
    return value === null || value === undefined ? '' : String(value);
  }

  getLong(columnIndex: number): number {
    const value = this.rows[this.index][columnIndex];
    return value === null || value === undefined ? 0 : Number(value);
  }

  getDouble(columnIndex: number): number {
    return this.getLong(columnIndex);
  }

  isColumnNull(columnIndex: number): boolean {
    const value = this.rows[this.index][columnIndex];
    return value === null || value === undefined;
  }

  close(): void {
    // Nothing to release.
  }
}

export class NodeDatabase implements Database {
  private db: DatabaseSync;

  constructor(path: string, readOnly: boolean = false) {
    this.db = new DatabaseSync(path, { readOnly });
  }

  async query(sql: string, args: SqlValue[] = []): Promise<DbResult> {
    const statement = this.db.prepare(sql);
    const rows = statement.all(...args) as Record<string, SqlValue>[];
    if (rows.length === 0) {
      return new NodeResult([]);
    }
    const columns = Object.keys(rows[0]);
    const arrays = rows.map((row) => columns.map((name) => row[name]));
    return new NodeResult(arrays);
  }

  async execute(sql: string, args: SqlValue[] = []): Promise<void> {
    const statement = this.db.prepare(sql);
    statement.run(...args);
  }
}
