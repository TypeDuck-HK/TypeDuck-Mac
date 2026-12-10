import { relationalStore } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';
import { fileIo } from '@kit.CoreFileKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { Database, DbResult, SqlValue } from '../core/Database';

const TAG: string = 'TypeDuckRdb';

class RdbResult implements DbResult {
  private result: relationalStore.ResultSet;
  rowCount: number;

  constructor(result: relationalStore.ResultSet) {
    this.result = result;
    this.rowCount = result.rowCount;
  }

  goToFirstRow(): boolean {
    return this.result.goToFirstRow();
  }

  goToNextRow(): boolean {
    return this.result.goToNextRow();
  }

  getString(columnIndex: number): string {
    return this.result.getString(columnIndex);
  }

  getLong(columnIndex: number): number {
    return this.result.getLong(columnIndex);
  }

  getDouble(columnIndex: number): number {
    return this.result.getDouble(columnIndex);
  }

  isColumnNull(columnIndex: number): boolean {
    return this.result.isColumnNull(columnIndex);
  }

  close(): void {
    this.result.close();
  }
}

/**
 * relationalStore-backed SQLite adapter.
 *
 * The bundled lexicon is a normal SQLite file. On first launch it is copied
 * from rawfile into the application sandbox and opened by the RDB framework.
 */
export class RdbDatabase implements Database {
  private store: relationalStore.RdbStore;

  private constructor(store: relationalStore.RdbStore) {
    this.store = store;
  }

  static async open(
    context: common.Context, name: string, seedRawFile?: string
  ): Promise<RdbDatabase> {
    if (seedRawFile !== undefined) {
      await RdbDatabase.ensureSeeded(context, name, seedRawFile);
    }
    const config: relationalStore.StoreConfig = {
      name: name,
      securityLevel: relationalStore.SecurityLevel.S1
    };
    const store = await relationalStore.getRdbStore(context, config);
    return new RdbDatabase(store);
  }

  private static async ensureSeeded(
    context: common.Context, name: string, rawFile: string
  ): Promise<void> {
    const databaseDir = context.databaseDir;
    if (databaseDir.length === 0) {
      throw new Error('databaseDir is unavailable');
    }
    try {
      if (!fileIo.accessSync(databaseDir)) {
        fileIo.mkdirSync(databaseDir);
      }
    } catch (error) {
      // The directory normally exists; let openSync report a real failure.
    }
    const rdbDir = databaseDir + '/rdb';
    try {
      if (!fileIo.accessSync(rdbDir)) {
        fileIo.mkdirSync(rdbDir);
      }
    } catch (error) {
    }
    const targetPath = rdbDir + '/' + name;
    try {
      const data = await context.resourceManager.getRawFileContent(rawFile);
      const expectedSize = data.byteLength;
      let existingSize = 0;
      try {
        if (fileIo.accessSync(targetPath)) {
          existingSize = fileIo.statSync(targetPath).size;
        }
      } catch (error) {
        existingSize = 0;
      }
      if (existingSize >= expectedSize * 0.9) {
        return;
      }
      hilog.info(0x0000, TAG,
        'Seeding %{public}s: existing=%{public}d expected=%{public}d',
        name, existingSize, expectedSize);
      const tempPath = targetPath + '.' + Date.now().toString() +
        Math.floor(Math.random() * 1000000).toString() + '.tmp';
      const file = fileIo.openSync(
        tempPath,
        fileIo.OpenMode.READ_WRITE | fileIo.OpenMode.CREATE | fileIo.OpenMode.TRUNC
      );
      try {
        const exact = data.buffer.slice(
          data.byteOffset, data.byteOffset + data.byteLength
        ) as ArrayBuffer;
        fileIo.writeSync(file.fd, exact);
        fileIo.fsyncSync(file.fd);
      } finally {
        fileIo.closeSync(file);
      }
      if (fileIo.accessSync(targetPath)) {
        fileIo.unlinkSync(targetPath);
      }
      fileIo.renameSync(tempPath, targetPath);
      hilog.info(0x0000, TAG, 'Seeded database %{public}s', name);
    } catch (error) {
      const err = error as BusinessError;
      hilog.error(0x0000, TAG, 'Failed to seed database: %{public}s', err.message);
      throw new Error(err.message);
    }
  }

  async query(sql: string, args: SqlValue[] = []): Promise<DbResult> {
    const bindArgs: relationalStore.ValueType[] = [];
    for (const value of args) {
      bindArgs.push(value);
    }
    const result = await this.store.querySql(sql, bindArgs);
    return new RdbResult(result);
  }

  async execute(sql: string, args: SqlValue[] = []): Promise<void> {
    const bindArgs: relationalStore.ValueType[] = [];
    for (const value of args) {
      bindArgs.push(value);
    }
    await this.store.executeSql(sql, bindArgs);
  }
}
