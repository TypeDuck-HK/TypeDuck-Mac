import { characterCount, firstCodePoint, lastCodePoint, SPACE } from './StringUtils';

export enum CandidateType {
  Cantonese = 0,
  Text = 1,
  Emoji = 2,
  Symbol = 3,
  Compose = 4,
}

export enum Language {
  Cantonese = 0,
  English = 1,
  Hindi = 2,
  Indonesian = 3,
  Nepali = 4,
  Urdu = 5,
  Unicode = 6,
}

export enum CharacterStandard {
  Traditional = 1,
  Simplified = 2,
}

export enum CharacterForm {
  HalfWidth = 1,
  FullWidth = 2,
}

export enum PunctuationForm {
  Cantonese = 1,
  English = 2,
}

export enum InputMethodMode {
  Cantonese = 1,
  ABC = 2,
}

export enum CangjieVariant {
  Cangjie5 = 1,
  Cangjie3 = 2,
  Quick5 = 3,
  Quick3 = 4,
}

export function languageName(language: Language): string {
  switch (language) {
    case Language.Cantonese:
      return 'Cantonese';
    case Language.English:
      return 'English';
    case Language.Hindi:
      return 'Hindi';
    case Language.Indonesian:
      return 'Indonesian';
    case Language.Nepali:
      return 'Nepali';
    case Language.Urdu:
      return 'Urdu';
    default:
      return 'Unicode';
  }
}

export function languageFromName(name: string): Language | undefined {
  const all: Language[] = [
    Language.Cantonese, Language.English, Language.Hindi,
    Language.Indonesian, Language.Nepali, Language.Urdu, Language.Unicode,
  ];
  for (const language of all) {
    if (languageName(language) === name) {
      return language;
    }
  }
  return undefined;
}

export function isLatinLanguage(language: Language): boolean {
  return language === Language.English || language === Language.Indonesian;
}

export function isDevanagariLanguage(language: Language): boolean {
  return language === Language.Hindi || language === Language.Nepali;
}

export function isRTLLanguage(language: Language): boolean {
  return language === Language.Urdu;
}

export function isAnnotationLanguage(language: Language): boolean {
  return language === Language.Cantonese || language === Language.Unicode;
}

export class Comment {
  language: Language;
  text: string;

  constructor(language: Language, text: string) {
    this.language = language;
    this.text = text;
  }
}

export function isValid(value: string): boolean {
  return value.length > 0 && value !== 'X';
}

export class Notation {
  word: string = '';
  jyutping: string = '';
  frequency: number = 0;
  altFrequency: number = 0;
  pronunciationOrder: number = 1;
  isSandhi: boolean = false;
  literaryColloquial: string = '';
  partOfSpeech: string = '';
  register: string = '';
  label: string = '';
  normalized: string = '';
  written: string = '';
  vernacular: string = '';
  collocation: string = '';
  english: string = '';
  urdu: string = '';
  nepali: string = '';
  hindi: string = '';
  indonesian: string = '';

  static create(
    word: string,
    jyutping: string,
    frequency: number,
    altFrequency: number,
    pronunciationOrder: number,
    isSandhi: boolean,
    literaryColloquial: string,
    partOfSpeech: string,
    register: string,
    label: string,
    normalized: string,
    written: string,
    vernacular: string,
    collocation: string,
    english: string,
    urdu: string,
    nepali: string,
    hindi: string,
    indonesian: string
  ): Notation {
    const notation = new Notation();
    notation.word = word;
    notation.jyutping = jyutping;
    notation.frequency = frequency;
    notation.altFrequency = altFrequency;
    notation.pronunciationOrder = pronunciationOrder;
    notation.isSandhi = isSandhi;
    notation.literaryColloquial = literaryColloquial;
    notation.partOfSpeech = partOfSpeech;
    notation.register = register;
    notation.label = label;
    notation.normalized = normalized;
    notation.written = written;
    notation.vernacular = vernacular;
    notation.collocation = collocation;
    notation.english = english;
    notation.urdu = urdu;
    notation.nepali = nepali;
    notation.hindi = hindi;
    notation.indonesian = indonesian;
    return notation;
  }

  isEqual(other: Notation): boolean {
    return this.word === other.word && this.jyutping === other.jyutping;
  }

  comments(): Comment[] {
    const result: Comment[] = [];
    if (isValid(this.english)) {
      result.push(new Comment(Language.English, this.english));
    }
    if (isValid(this.hindi)) {
      result.push(new Comment(Language.Hindi, this.hindi));
    }
    if (isValid(this.indonesian)) {
      result.push(new Comment(Language.Indonesian, this.indonesian));
    }
    if (isValid(this.nepali)) {
      result.push(new Comment(Language.Nepali, this.nepali));
    }
    if (isValid(this.urdu)) {
      result.push(new Comment(Language.Urdu, this.urdu));
    }
    return result;
  }

  /** Whether the candidate has a detail panel worth showing. */
  hasDetail(): boolean {
    return isValid(this.partOfSpeech) || isValid(this.register) ||
      isValid(this.normalized) || isValid(this.written) ||
      isValid(this.vernacular) || isValid(this.collocation) ||
      this.comments().length > 0;
  }
}

export class Candidate {
  type: CandidateType = CandidateType.Cantonese;
  text: string = '';
  lexiconText: string = '';
  romanization: string = '';
  input: string = '';
  mark: string = '';
  order: number = 0;
  notation: Notation | undefined = undefined;
  subNotations: Notation[] = [];

  static create(
    type: CandidateType,
    text: string,
    lexiconText: string,
    romanization: string,
    input: string,
    mark: string,
    order: number,
    notation?: Notation,
    subNotations?: Notation[]
  ): Candidate {
    const candidate = new Candidate();
    candidate.type = type;
    candidate.text = text;
    candidate.lexiconText = lexiconText;
    candidate.romanization = romanization;
    candidate.input = input;
    candidate.mark = mark;
    candidate.order = order;
    candidate.notation = notation;
    candidate.subNotations = subNotations ?? [];
    return candidate;
  }

  static cantonese(
    text: string,
    romanization: string,
    input: string,
    mark?: string,
    order?: number,
    notation?: Notation
  ): Candidate {
    return Candidate.create(
      CandidateType.Cantonese, text, text, romanization, input,
      mark ?? input, order ?? 0, notation
    );
  }

  static fromNotation(notation: Notation, input: string, mark?: string, order?: number): Candidate {
    return Candidate.create(
      CandidateType.Cantonese, notation.word, notation.word, notation.jyutping,
      input, mark ?? input, order ?? 0, notation
    );
  }

  static symbol(
    symbol: string,
    cantonese: string,
    romanization: string,
    input: string,
    isEmoji: boolean
  ): Candidate {
    return Candidate.create(
      isEmoji ? CandidateType.Emoji : CandidateType.Symbol,
      symbol, cantonese, romanization, input, input, 0
    );
  }

  static compose(text: string, comment: string, secondaryComment: string, input: string): Candidate {
    return Candidate.create(
      CandidateType.Compose, text, comment, secondaryComment, input, input, 0
    );
  }

  isCantonese(): boolean {
    return this.type === CandidateType.Cantonese;
  }

  isNotCantonese(): boolean {
    return this.type !== CandidateType.Cantonese;
  }

  isCompound(): boolean {
    return this.subNotations.length > 0;
  }

  isUserLexicon(): boolean {
    return this.order < 0;
  }

  isEqual(other: Candidate): boolean {
    if (this.type !== other.type) {
      return false;
    }
    if (this.isCantonese() && other.isCantonese()) {
      return this.text === other.text && this.romanization === other.romanization;
    }
    return this.text === other.text;
  }

  /** Smaller is preferred. Mirrors Candidate.< in CoreIME. */
  static compare(lhs: Candidate, rhs: Candidate): number {
    const lhsInput = characterCount(lhs.input);
    const rhsInput = characterCount(rhs.input);
    if (lhsInput !== rhsInput) {
      return lhsInput > rhsInput ? -1 : 1;
    }
    const lhsText = characterCount(lhs.text);
    const rhsText = characterCount(rhs.text);
    if (lhsText !== rhsText) {
      return lhsText < rhsText ? -1 : 1;
    }
    if (lhs.order !== rhs.order) {
      return lhs.order < rhs.order ? -1 : 1;
    }
    return 0;
  }

  /** Merge two Cantonese candidates into a multi-word candidate. */
  static merge(lhs: Candidate, rhs: Candidate): Candidate | undefined {
    if (!lhs.isCantonese() || !rhs.isCantonese()) {
      return undefined;
    }
    const subNotations: Notation[] = [];
    if (lhs.notation !== undefined) {
      subNotations.push(lhs.notation);
    } else {
      for (const item of lhs.subNotations) {
        subNotations.push(item);
      }
    }
    if (rhs.notation !== undefined) {
      subNotations.push(rhs.notation);
    } else {
      for (const item of rhs.subNotations) {
        subNotations.push(item);
      }
    }
    const step = 1000000;
    return Candidate.create(
      CandidateType.Cantonese,
      lhs.text + rhs.text,
      lhs.lexiconText + rhs.lexiconText,
      lhs.romanization + SPACE + rhs.romanization,
      lhs.input + rhs.input,
      lhs.mark + SPACE + rhs.mark,
      (lhs.order + step) + (rhs.order + step),
      undefined,
      subNotations
    );
  }

  comments(): Comment[] {
    switch (this.type) {
      case CandidateType.Cantonese: {
        if (this.notation !== undefined) {
          return this.notation.comments();
        }
        return [];
      }
      case CandidateType.Emoji:
      case CandidateType.Symbol:
      case CandidateType.Compose: {
        const result: Comment[] = [];
        if (isValid(this.lexiconText)) {
          result.push(new Comment(Language.Cantonese, '〔' + this.lexiconText + '〕'));
        }
        if (this.type === CandidateType.Compose && isValid(this.romanization)) {
          result.push(new Comment(Language.Unicode, this.romanization));
        }
        return result;
      }
      default:
        return [];
    }
  }

  /** A stable key used for de-duplication. */
  uniqueKey(): string {
    return this.type.toString() + '\u0001' + this.text + '\u0001' + this.romanization;
  }

  firstCharacter(): string {
    return firstCodePoint(this.text);
  }

  lastCharacter(): string {
    return lastCodePoint(this.text);
  }
}

export class SegmentToken {
  text: string = '';
  origin: string = '';

  constructor(text: string, origin: string) {
    this.text = text;
    this.origin = origin;
  }
}

export type SegmentScheme = SegmentToken[];

export class SegmentationInfo {
  schemes: SegmentScheme[] = [];

  get first(): SegmentScheme | undefined {
    return this.schemes.length === 0 ? undefined : this.schemes[0];
  }

  get maxSchemeLength(): number {
    if (this.schemes.length === 0) {
      return 0;
    }
    return schemeLength(this.schemes[0]);
  }

  isNotEmpty(): boolean {
    return this.schemes.length > 0;
  }
}

export function schemeLength(scheme: SegmentScheme): number {
  let total: number = 0;
  for (const token of scheme) {
    total += characterCount(token.text);
  }
  return total;
}

export function schemeInput(scheme: SegmentScheme): string {
  let result: string = '';
  for (const token of scheme) {
    result += token.text;
  }
  return result;
}

export function schemeOrigin(scheme: SegmentScheme): string {
  let result: string = '';
  for (const token of scheme) {
    result += token.origin;
  }
  return result;
}

export function schemeAnchors(scheme: SegmentScheme): string {
  let result: string = '';
  for (const token of scheme) {
    const anchor = firstCodePoint(token.text);
    result += anchor === 'y' ? 'j' : anchor;
  }
  return result;
}

export function schemeMark(scheme: SegmentScheme): string {
  const parts: string[] = [];
  for (const token of scheme) {
    parts.push(token.text);
  }
  return parts.join(SPACE);
}

export class DisplayCandidate {
  candidate: Candidate;
  candidateIndex: number;
  comments: Comment[];

  constructor(candidate: Candidate, candidateIndex: number) {
    this.candidate = candidate;
    this.candidateIndex = candidateIndex;
    this.comments = candidate.comments();
  }
}
