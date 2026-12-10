import { Database } from './Database';
import { Engine } from './Engine';
import {
  Candidate, CangjieVariant, CharacterStandard, SegmentationInfo, SegmentToken
} from './Model';
import { PinyinSegmentor } from './PinyinSegmentor';
import { Segmentor } from './Segmentor';
import { Settings } from './Settings';
import { Simplifier, transformCandidate } from './Simplifier';
import { UserLexicon } from './UserLexicon';

/**
 * Facade shared by the phone keyboard and the desktop candidate panel.
 *
 * All SQLite access is async because HarmonyOS relationalStore is async.
 */
export class TypeDuckEngine {
  private readonly lexiconDb: Database;
  private readonly userDb: Database;
  private readonly settings: Settings;
  private engine: Engine | undefined = undefined;
  private segmentor: Segmentor | undefined = undefined;
  private pinyinSegmentor: PinyinSegmentor | undefined = undefined;
  private simplifier: Simplifier | undefined = undefined;
  private userLexicon: UserLexicon | undefined = undefined;
  private ready: boolean = false;

  constructor(lexiconDb: Database, userDb: Database, settings: Settings) {
    this.lexiconDb = lexiconDb;
    this.userDb = userDb;
    this.settings = settings;
  }

  async initialize(): Promise<void> {
    if (this.ready) {
      return;
    }
    const bootstrapEngine = new Engine(
      this.lexiconDb,
      new Segmentor(new Map<number, SegmentToken>()),
      new PinyinSegmentor([])
    );
    const syllables = await bootstrapEngine.loadSyllables();
    const pinyinSyllables = await bootstrapEngine.loadPinyinSyllables();
    const t2s = await bootstrapEngine.loadT2S();
    const segmentor = new Segmentor(syllables);
    const pinyinSegmentor = new PinyinSegmentor(pinyinSyllables);
    this.segmentor = segmentor;
    this.pinyinSegmentor = pinyinSegmentor;
    this.engine = new Engine(this.lexiconDb, segmentor, pinyinSegmentor);
    this.simplifier = new Simplifier(t2s);
    this.userLexicon = new UserLexicon(this.userDb);
    this.ready = true;
  }

  isReady(): boolean {
    return this.ready;
  }

  segmentation(text: string): SegmentationInfo {
    if (this.segmentor === undefined) {
      return new SegmentationInfo();
    }
    return this.segmentor.segment(text);
  }

  pinyinSegmentation(text: string): string[][] {
    if (this.pinyinSegmentor === undefined) {
      return [];
    }
    return this.pinyinSegmentor.segment(text);
  }

  async suggest(text: string, needsSymbols: boolean): Promise<Candidate[]> {
    if (!this.ready || this.engine === undefined || this.userLexicon === undefined) {
      return [];
    }
    const segmentation: SegmentationInfo = this.segmentation(text);
    const user = this.settings.inputMemoryOn
      ? await this.userLexicon.suggest(text, segmentation)
      : [];
    const lexicon = await this.engine.suggest(text, segmentation, needsSymbols);
    const combined: Candidate[] = [];
    const seen: Set<string> = new Set<string>();
    for (const candidate of user.concat(lexicon)) {
      const key = candidate.uniqueKey();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(candidate);
      }
    }
    return this.transformAll(combined, this.settings.characterStandard);
  }

  async reverseLookup(text: string, input: string, mark?: string): Promise<Candidate[]> {
    if (this.engine === undefined) {
      return [];
    }
    const candidates = await this.engine.reverseLookup(text, input, mark);
    return this.transformAll(candidates, this.settings.characterStandard);
  }

  async cangjieReverseLookup(text: string, variant: CangjieVariant): Promise<Candidate[]> {
    if (this.engine === undefined) {
      return [];
    }
    const candidates = await this.engine.cangjieReverseLookup(text, variant);
    return this.transformAll(candidates, this.settings.characterStandard);
  }

  async strokeReverseLookup(text: string): Promise<Candidate[]> {
    if (this.engine === undefined) {
      return [];
    }
    const candidates = await this.engine.strokeReverseLookup(text);
    return this.transformAll(candidates, this.settings.characterStandard);
  }

  async structureReverseLookup(
    text: string, input: string, segmentation: SegmentationInfo
  ): Promise<Candidate[]> {
    if (this.engine === undefined) {
      return [];
    }
    const candidates = await this.engine.structureReverseLookup(text, input, segmentation);
    return this.transformAll(candidates, this.settings.characterStandard);
  }

  async pinyinReverseLookup(text: string, schemes: string[][]): Promise<Candidate[]> {
    if (this.engine === undefined) {
      return [];
    }
    const candidates = await this.engine.pinyinReverseLookup(text, schemes);
    return this.transformAll(candidates, this.settings.characterStandard);
  }

  async handleUserSelection(candidate: Candidate | undefined): Promise<void> {
    if (this.userLexicon !== undefined) {
      await this.userLexicon.handle(candidate);
    }
  }

  async removeUserCandidate(candidate: Candidate): Promise<void> {
    if (this.userLexicon !== undefined) {
      await this.userLexicon.removeItem(candidate);
    }
  }

  async clearUserLexicon(): Promise<void> {
    if (this.userLexicon !== undefined) {
      await this.userLexicon.deleteAll();
    }
  }

  private transformAll(candidates: Candidate[], standard: CharacterStandard): Candidate[] {
    if (this.simplifier === undefined) {
      return candidates;
    }
    const transformed: Candidate[] = [];
    for (const candidate of candidates) {
      transformed.push(transformCandidate(candidate, standard, this.simplifier));
    }
    return transformed;
  }
}
