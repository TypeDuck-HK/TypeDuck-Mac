import { common } from '@kit.AbilityKit';
import { InputSession } from '../core/InputSession';
import { Settings } from '../core/Settings';
import { TypeDuckEngine } from '../core/TypeDuckEngine';
import { RdbDatabase } from './RdbDatabase';
import { SettingsStore } from './SettingsStore';

const LEXICON_DB_NAME: string = 'typeduck_lexicon_v3.db';
const USER_DB_NAME: string = 'typeduck_user.db';

/**
 * Process-wide service. InputMethodExtensionAbility and the settings UI each
 * get a service instance for their own context; both use the same on-disk
 * preferences and databases.
 */
export class TypeDuckService {
  private static instance: TypeDuckService | undefined = undefined;
  private static loading: Promise<TypeDuckService> | undefined = undefined;

  readonly context: common.Context;
  settings: Settings;
  engine: TypeDuckEngine;
  session: InputSession;

  private constructor(
    context: common.Context, settings: Settings, engine: TypeDuckEngine
  ) {
    this.context = context;
    this.settings = settings;
    this.engine = engine;
    this.session = new InputSession(engine, settings);
    AppStorage.setOrCreate('typeduckSession', this.session);
    AppStorage.setOrCreate('typeduckSettings', settings);
    AppStorage.set('typeduckSession', this.session);
    AppStorage.set('typeduckSettings', settings);
  }

  static async get(context: common.Context): Promise<TypeDuckService> {
    if (TypeDuckService.instance !== undefined) {
      return TypeDuckService.instance;
    }
    if (TypeDuckService.loading !== undefined) {
      return TypeDuckService.loading;
    }
    TypeDuckService.loading = TypeDuckService.create(context);
    try {
      const service = await TypeDuckService.loading;
      TypeDuckService.instance = service;
      return service;
    } finally {
      TypeDuckService.loading = undefined;
    }
  }

  private static async create(context: common.Context): Promise<TypeDuckService> {
    const settings = await SettingsStore.load(context);
    const lexiconDb = await RdbDatabase.open(context, LEXICON_DB_NAME, 'imedb.sqlite3');
    const userDb = await RdbDatabase.open(context, USER_DB_NAME);
    const engine = new TypeDuckEngine(lexiconDb, userDb, settings);
    await engine.initialize();
    return new TypeDuckService(context, settings, engine);
  }

  async saveSettings(): Promise<void> {
    await SettingsStore.save(this.context, this.settings);
  }
}
