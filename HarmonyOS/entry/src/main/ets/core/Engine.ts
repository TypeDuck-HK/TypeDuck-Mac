/**
 * TypeDuck HarmonyOS 移植 — 由 Keenran Lee 移植到 ArkTS / ArkUI。
 * Ported to HarmonyOS by Keenran Lee. Upstream: TypeDuck-HK (GPL-3.0-or-later).
 */
import { Database, DbResult } from './Database';
import { stableHash } from './Hash';
import { Segmentor } from './Segmentor';
import { PinyinSegmentor } from './PinyinSegmentor';
import {
  Candidate, CandidateType, CangjieVariant, Notation, SegmentScheme,
  SegmentationInfo, SegmentToken, schemeAnchors, schemeInput, schemeLength,
  schemeMark, schemeOrigin
} from './Model';
import {
  characterCount, dropFirstCodePoint, firstCodePoint, hasSeparators, hasTones,
  lastCodePoint, removedSeparators, removedSeparatorsTones, removedSpaces,
  removedSpacesTones, removedSpacesTonesSeparators, removedTones, spaceSeparated, tones,
  toneConverted
} from './StringUtils';

/** The TypeDuck Jyutping engine, ported from the upstream CoreIME logic. */
export class Engine {
  private db: Database;
  private segmentor: Segmentor;
  private pinyinSegmentor: PinyinSegmentor;
  private processCache: Map<number, boolean> = new Map<number, boolean>();

  constructor(db: Database, segmentor: Segmentor, pinyinSegmentor: PinyinSegmentor) {
    this.db = db;
    this.segmentor = segmentor;
    this.pinyinSegmentor = pinyinSegmentor;
  }

  async loadSyllables(): Promise<Map<number, SegmentToken>> {
    const map: Map<number, SegmentToken> = new Map<number, SegmentToken>();
    const result = await this.db.query(
      'SELECT code, token, origin FROM syllabletable;'
    );
    if (result.rowCount === 0) {
      result.close();
      return map;
    }
    if (result.goToFirstRow()) {
      do {
        const code = result.getLong(0);
        const token = result.getString(1);
        const origin = result.getString(2);
        map.set(code, new SegmentToken(token, origin));
      } while (result.goToNextRow());
    }
    result.close();
    return map;
  }

  async loadPinyinSyllables(): Promise<number[]> {
    const codes: number[] = [];
    const result = await this.db.query(
      'SELECT code FROM pinyinsyllabletable;'
    );
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        codes.push(result.getLong(0));
      } while (result.goToNextRow());
    }
    result.close();
    return codes;
  }

  async loadT2S(): Promise<Map<number, string>> {
    const map: Map<number, string> = new Map<number, string>();
    const result = await this.db.query(
      'SELECT traditional, simplified FROM t2stable;'
    );
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        map.set(result.getLong(0), result.getString(1));
      } while (result.goToNextRow());
    }
    result.close();
    return map;
  }

  // -----------------------------------------------------------------
  // Suggestions
  // -----------------------------------------------------------------

  async suggest(
    text: string, segmentation: SegmentationInfo, needsSymbols: boolean,
    asap: boolean = false
  ): Promise<Candidate[]> {
    const count = characterCount(text);
    if (count === 0) {
      return [];
    }
    if (count === 1) {
      switch (text) {
        case 'a': {
          const first = await this.pingMatch(text, text);
          const second = await this.pingMatch('aa', text, text);
          const shortcut = await this.shortcutMatch(text, 100);
          return first.concat(second, shortcut);
        }
        case 'o':
        case 'm':
        case 'e': {
          const ping = await this.pingMatch(text, text);
          const shortcut = await this.shortcutMatch(text, 100);
          return ping.concat(shortcut);
        }
        default:
          return this.shortcutMatch(text, 100);
      }
    }
    if (!asap) {
      return this.dispatch(text, segmentation, needsSymbols);
    }
    if (segmentation.maxSchemeLength === 0) {
      return this.processVerbatim(text);
    }
    const candidates = await this.query(text, segmentation, needsSymbols);
    return candidates.length === 0 ? this.processVerbatim(text) : candidates;
  }

  private async dispatch(
    text: string, segmentation: SegmentationInfo, needsSymbols: boolean
  ): Promise<Candidate[]> {
    const separators = hasSeparators(text);
    const hasSpaces = text.indexOf(' ') >= 0;
    const convertedText = toneConverted(text);
    const tonePresent = hasTones(convertedText);
    if (separators || tonePresent || hasSpaces) {
      const compact = removedSpacesTonesSeparators(convertedText);
      if (compact.length > 0) {
        const auto = await this.pingMatch(compact, text);
        if (auto.length > 0) {
          const exact: Candidate[] = [];
          const wanted = tonePresent
            ? removedSpaces(convertedText).toLowerCase()
            : removedSpacesTones(convertedText).toLowerCase();
          for (const candidate of auto) {
            const actual = tonePresent
              ? removedSpaces(candidate.romanization).toLowerCase()
              : removedSpacesTones(candidate.romanization).toLowerCase();
            if (wanted === actual) {
              exact.push(candidate);
            }
          }
          if (exact.length > 0) {
            return exact;
          }
        }
      }
    }
    if (separators && tonePresent) {
      const syllable = removedSeparatorsTones(text);
      const candidates = await this.pingMatch(syllable, text);
      const filtered: Candidate[] = [];
      for (const candidate of candidates) {
        if (text.startsWith(candidate.romanization)) {
          filtered.push(candidate);
        }
      }
      return filtered;
    }
    if (!separators && tonePresent) {
      return this.dispatchTones(text, segmentation);
    }
    if (separators && !tonePresent) {
      return this.dispatchSeparators(text, segmentation);
    }
    if (!separators && !tonePresent && !hasSpaces && text.length >= 2) {
      const lower = text.toLowerCase();
      if (lettersOnly(lower) === lower) {
        const phrases = await this.firstSyllableMatch(lower, 20);
        const normal = segmentation.maxSchemeLength === 0
          ? await this.processVerbatim(text)
          : await this.process(text, segmentation, needsSymbols);
        if (phrases.length === 0) {
          return normal;
        }
        const seen = new Set<string>();
        const merged: Candidate[] = [];
        for (const candidate of phrases) {
          const key = candidate.text + '\u0000' + candidate.romanization;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(candidate);
          }
        }
        for (const candidate of normal) {
          const key = candidate.text + '\u0000' + candidate.romanization;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(candidate);
          }
        }
        return merged;
      }
    }
    if (segmentation.maxSchemeLength === 0) {
      return this.processVerbatim(text);
    }
    return this.process(text, segmentation, needsSymbols);
  }

  private async dispatchTones(
    text: string, segmentation: SegmentationInfo
  ): Promise<Candidate[]> {
    const textTones = tones(text);
    const rawText = removedTonesText(text);
    const candidates = await this.query(rawText, segmentation, false);
    const qualified: Candidate[] = [];
    for (const item of candidates) {
      const continuous = removedSpaces(item.romanization);
      const continuousTones = tones(continuous);
      const textToneCount = textTones.length;
      const continuousToneCount = continuousTones.length;
      if (textToneCount === 1 && continuousToneCount === 1) {
        if (textTones !== continuousTones) {
          continue;
        }
        const nextChar = dropFirstCodePoint(text, characterCount(item.input));
        if (nextChar.length === 0 || !isToneChar(nextChar.charAt(0))) {
          continue;
        }
        qualified.push(Candidate.cantonese(
          item.text, item.romanization, item.input + textTones,
          item.mark, item.order, item.notation
        ));
      } else if (textToneCount === 1 && continuousToneCount === 2) {
        const isToneLast = lastCodePoint(text) >= '1' && lastCodePoint(text) <= '6';
        if (isToneLast) {
          if (!continuousTones.endsWith(textTones)) {
            continue;
          }
          const nextChar = dropFirstCodePoint(text, characterCount(item.input));
          if (nextChar.length === 0 || !isToneChar(nextChar.charAt(0))) {
            continue;
          }
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, text, item.mark, item.order, item.notation
          ));
        } else {
          if (!continuous.startsWith(text)) {
            continue;
          }
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, text, item.mark, item.order, item.notation
          ));
        }
      } else if (textToneCount === 2 && continuousToneCount === 1) {
        if (!textTones.startsWith(continuousTones)) {
          continue;
        }
        const nextChar = dropFirstCodePoint(text, characterCount(item.input));
        if (nextChar.length === 0 || !isToneChar(nextChar.charAt(0))) {
          continue;
        }
        qualified.push(Candidate.cantonese(
          item.text, item.romanization, item.input + continuousTones,
          item.mark, item.order, item.notation
        ));
      } else if (textToneCount === 2 && continuousToneCount === 2) {
        if (textTones !== continuousTones) {
          continue;
        }
        const isToneLast = lastCodePoint(text) >= '1' && lastCodePoint(text) <= '6';
        if (isToneLast) {
          if (characterCount(item.input) !== characterCount(text) - 2) {
            continue;
          }
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, text, item.mark, item.order, item.notation
          ));
        } else {
          const tail = dropFirstCodePoint(text, characterCount(item.input) + 1);
          if (tail.charAt(0) !== textTones.charAt(textTones.length - 1)) {
            continue;
          }
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, item.input + textTones,
            item.mark, item.order, item.notation
          ));
        }
      } else {
        if (continuous.startsWith(text)) {
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, text, item.mark, item.order, item.notation
          ));
        } else if (text.startsWith(continuous)) {
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, continuous, item.mark, item.order, item.notation
          ));
        }
      }
    }
    qualified.sort((lhs, rhs) => characterCount(rhs.input) - characterCount(lhs.input));
    return qualified;
  }

  private async dispatchSeparators(
    text: string, segmentation: SegmentationInfo
  ): Promise<Candidate[]> {
    const textParts: string[] = [];
    for (const part of text.split('\u0027')) {
      textParts.push(part);
    }
    const isHeadingSeparator = text.charAt(0) === '\u0027';
    const isTrailingSeparator = text.charAt(text.length - 1) === '\u0027';
    const separatorCount = text.split('\u0027').length - 1;
    const rawText = removedSeparators(text);
    const candidates = await this.query(rawText, segmentation, false);
    const qualified: Candidate[] = [];
    for (const item of candidates) {
      const syllables: string[] = removedTones(item.romanization).split(' ');
      if (!stringArraysEqual(syllables, textParts)) {
        if (isHeadingSeparator) {
          continue;
        }
        if (separatorCount === 1 && isTrailingSeparator) {
          if (syllables.length !== 1) {
            continue;
          }
          if (characterCount(item.input) !== characterCount(text) - 1) {
            continue;
          }
          qualified.push(Candidate.cantonese(
            item.text, item.romanization, text, item.mark, item.order, item.notation
          ));
        } else if (separatorCount === 1) {
          if (syllables.length === 1) {
            if (item.input !== textParts[0]) {
              continue;
            }
            qualified.push(Candidate.cantonese(
              item.text, item.romanization, item.input + '\u0027',
              item.mark, item.order, item.notation
            ));
          } else if (syllables.length === 2) {
            if (syllables[0] !== textParts[0]) {
              continue;
            }
            qualified.push(Candidate.cantonese(
              item.text, item.romanization, item.input + '\u0027',
              item.mark, item.order, item.notation
            ));
          } else {
            continue;
          }
        } else if (separatorCount === 2 && isTrailingSeparator) {
          if (syllables.length === 1) {
            if (item.input !== textParts[0]) {
              continue;
            }
            qualified.push(Candidate.cantonese(
              item.text, item.romanization, item.input + '\u0027',
              item.mark, item.order, item.notation
            ));
          } else if (syllables.length === 2) {
            if (characterCount(item.input) !== characterCount(text) - 2) {
              continue;
            }
            if (syllables[0] !== textParts[0]) {
              continue;
            }
            qualified.push(Candidate.cantonese(
              item.text, item.romanization, text, item.mark, item.order, item.notation
            ));
          } else {
            continue;
          }
        } else {
          continue;
        }
      } else {
        qualified.push(Candidate.cantonese(
          item.text, item.romanization, text, item.mark, item.order, item.notation
        ));
      }
    }
    if (qualified.length > 0) {
      qualified.sort((lhs, rhs) => characterCount(rhs.input) - characterCount(lhs.input));
      return qualified;
    }
    const anchors: string[] = [];
    for (const part of textParts) {
      const first = firstCodePoint(part);
      if (first.length > 0) {
        anchors.push(first);
      }
    }
    const shortcuts = await this.shortcutMatch(anchors.join(''));
    const result: Candidate[] = [];
    for (const item of shortcuts) {
      const syllables: string[] = [];
      for (const syllable of item.romanization.split(' ')) {
        syllables.push(syllable.substring(0, syllable.length - 1));
      }
      if (syllables.length !== anchors.length) {
        continue;
      }
      let matched = true;
      for (let index = 0; index < anchors.length; index++) {
        const part = textParts[index];
        const anchorOnly = characterCount(part) === 1;
        if (anchorOnly) {
          matched = matched && syllables[index].startsWith(part);
        } else {
          matched = matched && syllables[index] === part;
        }
      }
      if (matched) {
        result.push(Candidate.cantonese(
          item.text, item.romanization, text, item.mark, item.order, item.notation
        ));
      }
    }
    return result;
  }

  private async processVerbatim(text: string, limit?: number): Promise<Candidate[]> {
    if (!(await this.canProcess(text))) {
      return [];
    }
    const textCount = characterCount(text);
    const collected: Candidate[] = [];
    for (let number = 0; number < textCount; number++) {
      const leading = dropLastCodePoint(text, number);
      const ping = await this.pingMatch(leading, leading, undefined, limit);
      const shortcut = await this.shortcutMatch(leading, limit);
      for (const item of ping.concat(shortcut)) {
        collected.push(item);
      }
    }
    const mapped: Candidate[] = [];
    for (const item of collected) {
      // Unique first, matching the upstream .uniqued() order.
      let duplicate = false;
      for (const existing of mapped) {
        if (existing.isEqual(item)) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) {
        continue;
      }
      const syllables = removedTones(item.romanization).split(' ');
      if (syllables.length === 0) {
        mapped.push(item);
        continue;
      }
      const lastSyllable = syllables[syllables.length - 1];
      if (!text.endsWith(lastSyllable)) {
        mapped.push(item);
        continue;
      }
      const isMatched = (syllables.length - 1 + characterCount(lastSyllable)) === textCount;
      if (!isMatched) {
        mapped.push(item);
        continue;
      }
      const anchors: string[] = [];
      for (let index = 0; index < syllables.length - 1; index++) {
        anchors.push(firstCodePoint(syllables[index]));
      }
      const mark = anchors.join('\u0020') + (anchors.length > 0 ? '\u0020' : '') + lastSyllable;
      mapped.push(Candidate.cantonese(
        item.text, item.romanization, text, mark, item.order, item.notation
      ));
    }
    return mapped.sort(Candidate.compare);
  }

  private async process(
    text: string, segmentation: SegmentationInfo, needsSymbols: boolean,
    limit?: number
  ): Promise<Candidate[]> {
    if (!(await this.canProcess(text))) {
      return [];
    }
    const textCount = characterCount(text);
    const primary = await this.query(text, segmentation, needsSymbols, limit);
    if (primary.length === 0) {
      return this.processVerbatim(text, 4);
    }
    const firstInputCount = characterCount(primary[0].input);
    if (firstInputCount === textCount) {
      return primary;
    }
    const prefixes: Candidate[] = [];
    if (segmentation.maxSchemeLength < textCount) {
      for (const scheme of segmentation.schemes) {
        const length = schemeLength(scheme);
        const tail = dropFirstCodePoint(text, length);
        const lastAnchor = firstCodePoint(tail);
        if (lastAnchor.length === 0) {
          continue;
        }
        const schemeAnchors = schemeAnchorsOf(scheme);
        const conjoined = schemeAnchors + tail;
        const anchors = schemeAnchors + lastAnchor;
        const schemeMarkText = schemeMark(scheme);
        const spacedMark = schemeMarkText + '\u0020' + spaceSeparated(tail);
        const anchorMark = schemeMarkText + '\u0020' + tail;

        const conjoinedShortcuts = await this.shortcutMatch(conjoined, limit);
        for (const item of conjoinedShortcuts) {
          const rawRomanization = removedTones(item.romanization);
          if (!rawRomanization.startsWith(schemeMarkText)) {
            continue;
          }
          const tailAnchors: string[] = [];
          const tailSyllables = rawRomanization.substring(schemeMarkText.length).split(' ');
          for (const syllable of tailSyllables) {
            const anchor = firstCodePoint(syllable);
            if (anchor.length > 0) {
              tailAnchors.push(anchor);
            }
          }
          if (!stringArraysEqual(tailAnchors, charactersOf(tail))) {
            continue;
          }
          prefixes.push(Candidate.cantonese(
            item.text, item.romanization, text, spacedMark, item.order, item.notation
          ));
        }

        const anchorShortcuts = await this.shortcutMatch(anchors, limit);
        for (const item of anchorShortcuts) {
          if (!removedTones(item.romanization).startsWith(anchorMark)) {
            continue;
          }
          prefixes.push(Candidate.cantonese(
            item.text, item.romanization, text, anchorMark, item.order, item.notation
          ));
        }
      }
    }
    if (prefixes.length > 0) {
      return prefixes.concat(primary);
    }
    const headTexts: string[] = [];
    for (const item of primary) {
      if (!headTexts.includes(item.input)) {
        headTexts.push(item.input);
      }
    }
    const concatenated: Candidate[] = [];
    for (const headText of headTexts) {
      const headInputCount = characterCount(headText);
      const tailText = dropFirstCodePoint(text, headInputCount);
      if (!(await this.canProcess(tailText))) {
        continue;
      }
      const tailSegmentation = this.segmentor.segment(tailText);
      const tailCandidates = await this.process(tailText, tailSegmentation, false, 50);
      if (tailCandidates.length === 0) {
        continue;
      }
      tailCandidates.sort(Candidate.compare);
      let headCandidate: Candidate | undefined = undefined;
      for (const item of primary) {
        if (item.input === headText) {
          if (headCandidate === undefined || Candidate.compare(item, headCandidate) < 0) {
            headCandidate = item;
          }
        }
      }
      if (headCandidate === undefined) {
        continue;
      }
      const merged = Candidate.merge(headCandidate, tailCandidates[0]);
      if (merged !== undefined) {
        concatenated.push(merged);
      }
    }
    const uniqueConcatenated = uniquedCandidates(concatenated);
    uniqueConcatenated.sort(Candidate.compare);
    const preferred = uniqueConcatenated.slice(0, 1);
    return preferred.concat(primary);
  }

  private async query(
    text: string, segmentation: SegmentationInfo, needsSymbols: boolean,
    limit?: number
  ): Promise<Candidate[]> {
    const textCount = characterCount(text);
    const fullPing = await this.pingMatch(text, text, undefined, limit);
    const fullShortcut = await this.shortcutMatch(text, limit);
    const searches = await this.search(text, segmentation, limit);
    const preferredSearches: Candidate[] = [];
    for (const candidate of searches) {
      if (characterCount(candidate.input) === textCount) {
        preferredSearches.push(candidate);
      }
    }
    let fallback = uniquedCandidates(fullPing.concat(preferredSearches, fullShortcut, searches));
    const shouldContinue = needsSymbols && limit === undefined &&
      (fullPing.length > 0 || preferredSearches.length > 0);
    if (!shouldContinue) {
      return fallback;
    }
    const symbols = await this.searchSymbols(text, segmentation);
    if (symbols.length === 0) {
      return fallback;
    }
    const regular: Candidate[] = fullPing.concat(preferredSearches);
    for (let index = symbols.length - 1; index >= 0; index--) {
      const symbol = symbols[index];
      for (let target = 0; target < regular.length; target++) {
        if (regular[target].lexiconText === symbol.lexiconText &&
          regular[target].romanization === symbol.romanization) {
          regular.splice(target + 1, 0, symbol);
          break;
        }
      }
    }
    return uniquedCandidates(regular.concat(fullShortcut, searches));
  }

  private async search(
    text: string, segmentation: SegmentationInfo, limit?: number
  ): Promise<Candidate[]> {
    const textCount = characterCount(text);
    const perfect: SegmentScheme[] = [];
    for (const scheme of segmentation.schemes) {
      if (schemeLength(scheme) === textCount) {
        perfect.push(scheme);
      }
    }
    const collected: Candidate[] = [];
    if (perfect.length > 0) {
      for (const scheme of perfect) {
        for (let number = 0; number < scheme.length; number++) {
          const slice: SegmentScheme = scheme.slice(0, scheme.length - number);
          const anchors = schemeAnchorsOf(slice);
          const shortcutCode = stableHash(anchors);
          const pingCode = stableHash(schemeOrigin(slice));
          const input = schemeInput(slice);
          const mark = schemeMark(slice);
          const matched = await this.strictMatch(shortcutCode, pingCode, input, mark, limit);
          for (const item of matched) {
            collected.push(item);
          }
        }
      }
    } else {
      for (const scheme of segmentation.schemes) {
        const anchors = schemeAnchorsOf(scheme);
        const shortcutCode = stableHash(anchors);
        const pingCode = stableHash(schemeOrigin(scheme));
        const input = schemeInput(scheme);
        const mark = schemeMark(scheme);
        const matched = await this.strictMatch(shortcutCode, pingCode, input, mark, limit);
        for (const item of matched) {
          collected.push(item);
        }
      }
    }
    return orderedCandidates(collected, textCount);
  }

  // -----------------------------------------------------------------
  // SQLite lookups
  // -----------------------------------------------------------------

  private async shortcutMatch(text: string, limit?: number): Promise<Candidate[]> {
    const code = stableHash(text.split('y').join('j'));
    const max = limit ?? 50;
    const mark = spaceSeparated(text);
    const result = await this.db.query(
      'SELECT word, romanization, frequency, altfrequency, pronunciationorder, ' +
      'sandhi, literarycolloquial, partofspeech, register, label, normalized, ' +
      'written, vernacular, collocation, english, urdu, nepali, hindi, indonesian ' +
      'FROM lexicontable WHERE shortcut = ? LIMIT ?;',
      [code, max]
    );
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        const notation = readNotation(result, 0);
        candidates.push(Candidate.cantonese(
          notation.word, notation.jyutping, text, mark, 0, notation
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  private async pingMatch(
    text: string, input: string, mark?: string, limit?: number
  ): Promise<Candidate[]> {
    const code = stableHash(text);
    const max = limit ?? 1000;
    const columns = 'SELECT rowid, word, romanization, frequency, altfrequency, ' +
      'pronunciationorder, sandhi, literarycolloquial, partofspeech, register, ' +
      'label, normalized, written, vernacular, collocation, english, urdu, nepali, ' +
      'hindi, indonesian FROM lexicontable WHERE ping = ? LIMIT ?;';
    const result = await this.db.query(columns, [code, max]);
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        const order = result.getLong(0);
        const notation = readNotation(result, 1);
        const candidateMark = mark ?? removedTones(notation.jyutping);
        candidates.push(Candidate.cantonese(
          notation.word, notation.jyutping, input, candidateMark, order, notation
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  private async firstSyllableMatch(text: string, limit: number): Promise<Candidate[]> {
    const columns = 'SELECT rowid, word, romanization, frequency, altfrequency, ' +
      'pronunciationorder, sandhi, literarycolloquial, partofspeech, register, ' +
      'label, normalized, written, vernacular, collocation, english, urdu, nepali, ' +
      'hindi, indonesian FROM lexicontable WHERE ' +
      'romanization GLOB ? OR romanization GLOB ? OR romanization = ? OR romanization GLOB ? ' +
      'ORDER BY frequency DESC LIMIT ?;';
    const tonedSingle = text + '[1-6]';
    const tonedMulti = text + '[1-6] *';
    const plainMulti = text + ' *';
    const result = await this.db.query(columns, [
      tonedSingle, tonedMulti, text, plainMulti, limit
    ]);
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        const order = result.getLong(0);
        const notation = readNotation(result, 1);
        candidates.push(Candidate.cantonese(
          notation.word, notation.jyutping, text, text, order, notation
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  private async strictMatch(
    shortcut: number, ping: number, input: string, mark?: string, limit?: number
  ): Promise<Candidate[]> {
    const max = limit ?? 1000;
    const columns = 'SELECT rowid, word, romanization, frequency, altfrequency, ' +
      'pronunciationorder, sandhi, literarycolloquial, partofspeech, register, ' +
      'label, normalized, written, vernacular, collocation, english, urdu, nepali, ' +
      'hindi, indonesian FROM lexicontable WHERE ping = ? AND shortcut = ? LIMIT ?;';
    const result = await this.db.query(columns, [ping, shortcut, max]);
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        const order = result.getLong(0);
        const notation = readNotation(result, 1);
        const candidateMark = mark ?? removedTones(notation.jyutping);
        candidates.push(Candidate.cantonese(
          notation.word, notation.jyutping, input, candidateMark, order, notation
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  async canProcess(text: string): Promise<boolean> {
    if (text.length === 0) {
      return false;
    }
    const first = firstCodePoint(text);
    const anchor = first === 'y' ? 'j' : first;
    const code = stableHash(anchor);
    const cached = this.processCache.get(code);
    if (cached !== undefined) {
      return cached;
    }
    const result = await this.db.query(
      'SELECT rowid FROM lexicontable WHERE shortcut = ? LIMIT 1;', [code]
    );
    const available = result.rowCount > 0;
    result.close();
    this.processCache.set(code, available);
    return available;
  }

  // -----------------------------------------------------------------
  // Reverse lookup
  // -----------------------------------------------------------------

  async reverseLookup(text: string, input: string, mark?: string): Promise<Candidate[]> {
    const romanizations = await this.lookup(text);
    const candidates: Candidate[] = [];
    for (const romanization of romanizations) {
      const notation = await this.fetchNotation(text, romanization);
      candidates.push(Candidate.cantonese(
        text, romanization, input, mark ?? input, 0, notation
      ));
    }
    return candidates;
  }

  async lookup(text: string): Promise<string[]> {
    const count = characterCount(text);
    if (count === 0) {
      return [];
    }
    if (count === 1) {
      return this.matchWord(text);
    }
    const matched = await this.matchWord(text);
    if (matched.length > 0) {
      return matched;
    }
    let chars = text;
    const fetches: string[] = [];
    while (characterCount(chars) > 0) {
      const leading = await this.fetchLeading(chars);
      if (leading.romanization.length > 0) {
        fetches.push(leading.romanization);
        chars = dropFirstCodePoint(chars, Math.max(1, leading.charCount));
      } else {
        fetches.length = 0;
        break;
      }
    }
    if (fetches.length === 0) {
      return [];
    }
    return [fetches.join('\u0020')];
  }

  private async fetchLeading(word: string): Promise<LeadingResult> {
    let chars = word;
    let romanization: string = '';
    let matchedCount = 0;
    while (romanization.length === 0 && characterCount(chars) > 0) {
      const matches = await this.matchWord(chars);
      if (matches.length > 0) {
        romanization = matches[0];
      }
      matchedCount = characterCount(chars);
      chars = dropLastCodePoint(chars, 1);
    }
    return new LeadingResult(romanization, matchedCount);
  }

  private async matchWord(text: string): Promise<string[]> {
    const result = await this.db.query(
      'SELECT romanization FROM lexicontable WHERE word = ?;', [text]
    );
    const romanizations: string[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        romanizations.push(result.getString(0));
      } while (result.goToNextRow());
    }
    result.close();
    return romanizations;
  }

  async fetchNotation(word: string, romanization: string): Promise<Notation | undefined> {
    const ping = stableHash(removedSpacesTones(romanization));
    const result = await this.db.query(
      'SELECT word, romanization, frequency, altfrequency, pronunciationorder, ' +
      'sandhi, literarycolloquial, partofspeech, register, label, normalized, ' +
      'written, vernacular, collocation, english, urdu, nepali, hindi, indonesian ' +
      'FROM lexicontable WHERE ping = ? AND word = ? AND romanization = ? LIMIT 1;',
      [ping, word, romanization]
    );
    let notation: Notation | undefined = undefined;
    if (result.rowCount > 0 && result.goToFirstRow()) {
      notation = readNotation(result, 0);
    }
    result.close();
    return notation;
  }

  // -----------------------------------------------------------------
  // Shape / Pinyin / Structure reverse lookup
  // -----------------------------------------------------------------

  async cangjieReverseLookup(text: string, variant: CangjieVariant): Promise<Candidate[]> {
    switch (variant) {
      case CangjieVariant.Cangjie5:
        return this.shapeReverseLookup(text, 'cangjietable', 'cangjie5', 'cj5code', 'cj5complex');
      case CangjieVariant.Cangjie3:
        return this.shapeReverseLookup(text, 'cangjietable', 'cangjie3', 'cj3code', 'cj3complex');
      case CangjieVariant.Quick5:
        return this.shapeReverseLookup(text, 'quicktable', 'quick5', 'q5code', 'q5complex');
      default:
        return this.shapeReverseLookup(text, 'quicktable', 'quick3', 'q3code', 'q3complex');
    }
  }

  private async shapeReverseLookup(
    text: string, table: string, codeColumn: string,
    hashColumn: string, complexColumn: string
  ): Promise<Candidate[]> {
    const shapes: ShapeLexicon[] = [];
    const code = stableHash(text);
    const matched = await this.db.query(
      `SELECT rowid, word FROM ${table} WHERE ${hashColumn} = ?;`, [code]
    );
    if (matched.rowCount > 0 && matched.goToFirstRow()) {
      do {
        shapes.push(new ShapeLexicon(
          matched.getString(1), text, characterCount(text), matched.getLong(0)
        ));
      } while (matched.goToNextRow());
    }
    matched.close();
    const globbed: ShapeLexicon[] = [];
    const glob = await this.db.query(
      `SELECT rowid, word, ${complexColumn} FROM ${table} WHERE ${codeColumn} GLOB ? ORDER BY ${complexColumn} ASC LIMIT 100;`,
      [text + '*']
    );
    if (glob.rowCount > 0 && glob.goToFirstRow()) {
      do {
        globbed.push(new ShapeLexicon(
          glob.getString(1), text, glob.getLong(2), glob.getLong(0)
        ));
      } while (glob.goToNextRow());
    }
    glob.close();
    globbed.sort((lhs, rhs) => {
      if (lhs.complex !== rhs.complex) {
        return lhs.complex - rhs.complex;
      }
      return lhs.order - rhs.order;
    });
    const combined = uniquedShapes(shapes.concat(globbed));
    const result: Candidate[] = [];
    for (const shape of combined) {
      const candidates = await this.reverseLookup(shape.text, shape.input);
      for (const candidate of candidates) {
        result.push(candidate);
      }
    }
    return result;
  }

  async strokeReverseLookup(text: string): Promise<Candidate[]> {
    const shapes: ShapeLexicon[] = [];
    const code = stableHash(text);
    const matched = await this.db.query(
      'SELECT rowid, word FROM stroketable WHERE code = ?;', [code]
    );
    if (matched.rowCount > 0 && matched.goToFirstRow()) {
      do {
        shapes.push(new ShapeLexicon(
          matched.getString(1), text, characterCount(text), matched.getLong(0)
        ));
      } while (matched.goToNextRow());
    }
    matched.close();
    const globbed: ShapeLexicon[] = [];
    const glob = await this.db.query(
      'SELECT rowid, word, complex FROM stroketable WHERE stroke GLOB ? ORDER BY complex ASC LIMIT 100;',
      [text + '*']
    );
    if (glob.rowCount > 0 && glob.goToFirstRow()) {
      do {
        globbed.push(new ShapeLexicon(
          glob.getString(1), text, glob.getLong(2), glob.getLong(0)
        ));
      } while (glob.goToNextRow());
    }
    glob.close();
    globbed.sort((lhs, rhs) => {
      if (lhs.complex !== rhs.complex) {
        return lhs.complex - rhs.complex;
      }
      return lhs.order - rhs.order;
    });
    const combined = uniquedShapes(shapes.concat(globbed));
    const result: Candidate[] = [];
    for (const shape of combined) {
      const candidates = await this.reverseLookup(shape.text, shape.input);
      for (const candidate of candidates) {
        result.push(candidate);
      }
    }
    return result;
  }

  async structureReverseLookup(
    text: string, input: string, segmentation: SegmentationInfo
  ): Promise<Candidate[]> {
    const markFreeText = removedSpacesTonesSeparators(text);
    const matched = await this.structureProcess(markFreeText, segmentation);
    if (matched.length === 0) {
      return [];
    }
    const separators = hasSeparators(text);
    const tonePresent = hasTones(text);
    let filtered: Candidate[] = [];
    if (separators && tonePresent) {
      if (characterCount(text) - characterCount(markFreeText) !== 2) {
        return [];
      }
      const parts = removedTones(text).split('\u0027');
      for (const item of matched) {
        const syllables = removedTones(item.romanization).split(' ');
        if (stringArraysEqual(syllables, parts) &&
          lastCodePoint(item.romanization) === lastCodePoint(text)) {
          filtered.push(item);
        }
      }
    } else if (!separators && tonePresent) {
      const oneTone = characterCount(text) - characterCount(markFreeText) === 1;
      for (const item of matched) {
        if (removedSpaces(item.romanization).startsWith(text)) {
          filtered.push(item);
        } else if (oneTone && lastCodePoint(text) === lastCodePoint(item.romanization)) {
          filtered.push(item);
        }
      }
    } else if (separators && !tonePresent) {
      const parts = text.split('\u0027');
      for (const item of matched) {
        const syllables = removedTones(item.romanization).split(' ');
        if (stringArraysEqual(syllables, parts)) {
          filtered.push(item);
        }
      }
    } else {
      filtered = matched;
    }
    const result: Candidate[] = [];
    for (const item of filtered) {
      const looked = await this.reverseLookup(item.text, input);
      for (const candidate of looked) {
        result.push(candidate);
      }
    }
    return result;
  }

  private async structureProcess(
    text: string, segmentation: SegmentationInfo
  ): Promise<Candidate[]> {
    const matched = await this.structureMatch(text);
    const textCount = characterCount(text);
    const perfect: SegmentScheme[] = [];
    for (const scheme of segmentation.schemes) {
      if (schemeLength(scheme) === textCount) {
        perfect.push(scheme);
      }
    }
    if (perfect.length === 0) {
      return matched;
    }
    const result: Candidate[] = matched.slice();
    for (const scheme of perfect) {
      const pingText = schemeOrigin(scheme);
      const extra = await this.structureMatch(pingText);
      for (const item of extra) {
        result.push(item);
      }
    }
    return result;
  }

  private async structureMatch(text: string): Promise<Candidate[]> {
    const result = await this.db.query(
      'SELECT word, romanization FROM structuretable WHERE ping = ?;',
      [stableHash(text)]
    );
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        candidates.push(Candidate.cantonese(
          result.getString(0), result.getString(1), text
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  async pinyinReverseLookup(text: string, schemes: string[][]): Promise<Candidate[]> {
    let lexicons: PinyinLexicon[] = [];
    if (schemeSubelementCount(schemes) > 0) {
      lexicons = await this.pinyinProcess(text, schemes);
    } else {
      lexicons = await this.pinyinProcessVerbatim(text);
    }
    const result: Candidate[] = [];
    for (const lexicon of lexicons) {
      const candidates = await this.reverseLookup(lexicon.text, lexicon.input, lexicon.mark);
      for (const candidate of candidates) {
        result.push(candidate);
      }
    }
    return result;
  }

  private async pinyinProcessVerbatim(text: string, limit?: number): Promise<PinyinLexicon[]> {
    const collected: PinyinLexicon[] = [];
    const count = characterCount(text);
    for (let number = 0; number < count; number++) {
      const leading = dropLastCodePoint(text, number);
      const direct = await this.pinyinMatch(leading, limit);
      const shortcut = await this.pinyinShortcut(leading, limit);
      for (const item of direct.concat(shortcut)) {
        collected.push(item);
      }
    }
    return uniquedPinyin(collected);
  }

  private async pinyinProcess(
    text: string, schemes: string[][], limit?: number
  ): Promise<PinyinLexicon[]> {
    const textCount = characterCount(text);
    const primary = await this.pinyinQuery(text, schemes, limit);
    if (primary.length === 0) {
      return this.pinyinProcessVerbatim(text, limit);
    }
    const firstInputCount = characterCount(primary[0].input);
    if (firstInputCount === textCount) {
      return primary;
    }
    const prefixes: PinyinLexicon[] = [];
    let hasPerfect = false;
    for (const scheme of schemes) {
      if (summedLengthOf(scheme) === textCount) {
        hasPerfect = true;
        break;
      }
    }
    if (!hasPerfect) {
      for (const scheme of schemes) {
        const tail = dropFirstCodePoint(text, summedLengthOf(scheme));
        const lastAnchor = firstCodePoint(tail);
        if (lastAnchor.length === 0) {
          continue;
        }
        const anchors = anchorsOf(scheme) + lastAnchor;
        const text2mark = scheme.join('\u0020') + '\u0020' + tail;
        const shortcuts = await this.pinyinShortcut(anchors, limit);
        for (const item of shortcuts) {
          if (item.pinyin.startsWith(text2mark)) {
            prefixes.push(new PinyinLexicon(
              item.text, item.pinyin, text, text2mark, item.order
            ));
          }
        }
      }
    }
    if (prefixes.length > 0) {
      return prefixes.concat(primary);
    }
    const headTexts: string[] = [];
    for (const item of primary) {
      if (!headTexts.includes(item.input)) {
        headTexts.push(item.input);
      }
    }
    const concatenated: PinyinLexicon[] = [];
    for (const headText of headTexts) {
      const tailText = dropFirstCodePoint(text, characterCount(headText));
      const tailSegments = this.pinyinSegmentor.segment(tailText);
      const tails = await this.pinyinProcess(tailText, tailSegments, 50);
      if (tails.length === 0) {
        continue;
      }
      tails.sort(PinyinLexicon.compare);
      let head: PinyinLexicon | undefined = undefined;
      for (const item of primary) {
        if (item.input === headText) {
          if (head === undefined || PinyinLexicon.compare(item, head) < 0) {
            head = item;
          }
        }
      }
      if (head !== undefined) {
        concatenated.push(head.merge(tails[0]));
      }
    }
    const unique = uniquedPinyin(concatenated);
    unique.sort(PinyinLexicon.compare);
    return unique.slice(0, 1).concat(primary);
  }

  private async pinyinQuery(
    text: string, schemes: string[][], limit?: number
  ): Promise<PinyinLexicon[]> {
    const textCount = characterCount(text);
    const searches = await this.pinyinSearch(text, schemes, limit);
    const preferred: PinyinLexicon[] = [];
    for (const item of searches) {
      if (characterCount(item.input) === textCount) {
        preferred.push(item);
      }
    }
    const matched = await this.pinyinMatch(text, limit);
    const shortcut = await this.pinyinShortcut(text, limit);
    return uniquedPinyin(matched.concat(preferred, shortcut, searches));
  }

  private async pinyinSearch(
    text: string, schemes: string[][], limit?: number
  ): Promise<PinyinLexicon[]> {
    const textCount = characterCount(text);
    const perfect: string[][] = [];
    for (const scheme of schemes) {
      if (summedLengthOf(scheme) === textCount) {
        perfect.push(scheme);
      }
    }
    const collected: PinyinLexicon[] = [];
    if (perfect.length > 0) {
      for (const scheme of perfect) {
        for (let number = 0; number < scheme.length; number++) {
          const pingText = scheme.slice(0, scheme.length - number).join('');
          const matched = await this.pinyinMatch(pingText, limit);
          for (const item of matched) {
            collected.push(item);
          }
        }
      }
    } else {
      for (const scheme of schemes) {
        const matched = await this.pinyinMatch(scheme.join(''), limit);
        for (const item of matched) {
          collected.push(item);
        }
      }
    }
    return orderedPinyin(collected, textCount);
  }

  private async pinyinMatch(text: string, limit?: number): Promise<PinyinLexicon[]> {
    const max = limit ?? 1000;
    const result = await this.db.query(
      'SELECT rowid, word, pinyin FROM pinyintable WHERE ping = ? LIMIT ?;',
      [stableHash(text), max]
    );
    const items: PinyinLexicon[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        items.push(new PinyinLexicon(
          result.getString(1), result.getString(2), text,
          result.getString(2), result.getLong(0)
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return items;
  }

  private async pinyinShortcut(text: string, limit?: number): Promise<PinyinLexicon[]> {
    const max = limit ?? 50;
    const result = await this.db.query(
      'SELECT rowid, word, pinyin FROM pinyintable WHERE shortcut = ? LIMIT ?;',
      [stableHash(text), max]
    );
    const items: PinyinLexicon[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        items.push(new PinyinLexicon(
          result.getString(1), result.getString(2), text,
          text, result.getLong(0)
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return items;
  }

  // -----------------------------------------------------------------
  // Emoji / symbols
  // -----------------------------------------------------------------

  private async searchSymbols(text: string, segmentation: SegmentationInfo): Promise<Candidate[]> {
    const regular = await this.symbolMatch(text, text);
    const textCount = characterCount(text);
    const perfect: SegmentScheme[] = [];
    for (const scheme of segmentation.schemes) {
      if (schemeLength(scheme) === textCount) {
        perfect.push(scheme);
      }
    }
    if (perfect.length === 0) {
      return regular;
    }
    const result: Candidate[] = regular.slice();
    for (const scheme of perfect) {
      const pingText = schemeOrigin(scheme);
      const extra = await this.symbolMatch(pingText, text);
      for (const item of extra) {
        result.push(item);
      }
    }
    return result;
  }

  private async symbolMatch(text: string, input: string): Promise<Candidate[]> {
    const result = await this.db.query(
      'SELECT category, codepoint, cantonese, romanization FROM symboltable WHERE ping = ?;',
      [stableHash(lettersOnly(text))]
    );
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        const category = result.getLong(0);
        const codepoint = result.getString(1);
        const cantonese = result.getString(2);
        const romanization = result.getString(3);
        const codePointText = (category === 1 || category === 4)
          ? (await this.mapSkinTone(codepoint) ?? codepoint)
          : codepoint;
        const symbolText = generateSymbol(codePointText);
        if (symbolText.length > 0) {
          candidates.push(Candidate.symbol(
            symbolText, cantonese, romanization, input, category !== 9
          ));
        }
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  private async mapSkinTone(source: string): Promise<string | undefined> {
    const result = await this.db.query(
      'SELECT target FROM emojiskinmapping WHERE source = ?;', [source]
    );
    let target: string | undefined = undefined;
    if (result.rowCount > 0 && result.goToFirstRow()) {
      target = result.getString(0);
    }
    result.close();
    return target;
  }
}

// -------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------

class LeadingResult {
  romanization: string;
  charCount: number;

  constructor(romanization: string, charCount: number) {
    this.romanization = romanization;
    this.charCount = charCount;
  }
}

class ShapeLexicon {
  text: string;
  input: string;
  complex: number;
  order: number;

  constructor(text: string, input: string, complex: number, order: number) {
    this.text = text;
    this.input = input;
    this.complex = complex;
    this.order = order;
  }

  key(): string {
    return this.text + '\u0001' + this.input;
  }
}

export class PinyinLexicon {
  text: string;
  pinyin: string;
  input: string;
  mark: string;
  order: number;

  constructor(
    text: string, pinyin: string, input: string, mark: string, order: number
  ) {
    this.text = text;
    this.pinyin = pinyin;
    this.input = input;
    this.mark = mark;
    this.order = order;
  }

  key(): string {
    return this.text + '\u0001' + this.input;
  }

  static compare(lhs: PinyinLexicon, rhs: PinyinLexicon): number {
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
    return 0;
  }

  merge(other: PinyinLexicon): PinyinLexicon {
    return new PinyinLexicon(
      this.text + other.text,
      this.pinyin + '\u0020' + other.pinyin,
      this.input + other.input,
      this.mark + '\u0020' + other.mark,
      0
    );
  }
}

function readNotation(result: DbResult, offset: number): Notation {
  return Notation.create(
    result.getString(offset),
    result.getString(offset + 1),
    result.getLong(offset + 2),
    result.getLong(offset + 3),
    result.getLong(offset + 4),
    result.getLong(offset + 5) === 1,
    result.getString(offset + 6),
    result.getString(offset + 7),
    result.getString(offset + 8),
    result.getString(offset + 9),
    result.getString(offset + 10),
    result.getString(offset + 11),
    result.getString(offset + 12),
    result.getString(offset + 13),
    result.getString(offset + 14),
    result.getString(offset + 15),
    result.getString(offset + 16),
    result.getString(offset + 17),
    result.getString(offset + 18)
  );
}

function uniquedCandidates(candidates: Candidate[]): Candidate[] {
  const seen: Set<string> = new Set<string>();
  const result: Candidate[] = [];
  for (const candidate of candidates) {
    const key = candidate.uniqueKey();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(candidate);
    }
  }
  return result;
}

function orderedCandidates(candidates: Candidate[], textCount: number): Candidate[] {
  const copy = candidates.slice();
  copy.sort((lhs, rhs) => {
    const lhsCount = characterCount(lhs.input);
    const rhsCount = characterCount(rhs.input);
    if (lhsCount < rhsCount) {
      return (lhs.order < rhs.order - 50000 &&
        characterCount(lhs.text) === characterCount(rhs.text)) ? -1 : 1;
    }
    if (lhsCount === rhsCount) {
      return lhs.order < rhs.order ? -1 : (lhs.order === rhs.order ? 0 : 1);
    }
    return characterCount(lhs.text) >= characterCount(rhs.text) ? -1 : 1;
  });
  return copy;
}

function uniquedShapes(shapes: ShapeLexicon[]): ShapeLexicon[] {
  const seen: Set<string> = new Set<string>();
  const result: ShapeLexicon[] = [];
  for (const shape of shapes) {
    const key = shape.key();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(shape);
    }
  }
  return result;
}

function uniquedPinyin(items: PinyinLexicon[]): PinyinLexicon[] {
  const seen: Set<string> = new Set<string>();
  const result: PinyinLexicon[] = [];
  for (const item of items) {
    const key = item.key();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

function orderedPinyin(items: PinyinLexicon[], textCount: number): PinyinLexicon[] {
  const copy = items.slice();
  copy.sort((lhs, rhs) => {
    const lhsCount = characterCount(lhs.input);
    const rhsCount = characterCount(rhs.input);
    if (lhsCount < rhsCount) {
      return (lhs.order < rhs.order - 50000 &&
        characterCount(lhs.text) === characterCount(rhs.text)) ? -1 : 1;
    }
    if (lhsCount === rhsCount) {
      return lhs.order < rhs.order ? -1 : (lhs.order === rhs.order ? 0 : 1);
    }
    return characterCount(lhs.text) >= characterCount(rhs.text) ? -1 : 1;
  });
  return copy;
}

function schemeAnchorsOf(scheme: SegmentScheme): string {
  return schemeAnchors(scheme);
}

function charactersOf(text: string): string[] {
  return Array.from(text);
}

function stringArraysEqual(lhs: string[], rhs: string[]): boolean {
  if (lhs.length !== rhs.length) {
    return false;
  }
  for (let index = 0; index < lhs.length; index++) {
    if (lhs[index] !== rhs[index]) {
      return false;
    }
  }
  return true;
}

function isToneChar(ch: string): boolean {
  return ch >= '1' && ch <= '6';
}

function removedTonesText(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isToneChar(ch)) {
      result += ch;
    }
  }
  return result;
}

function dropLastCodePoint(text: string, count: number): string {
  const list = Array.from(text);
  return list.slice(0, Math.max(0, list.length - count)).join('');
}

function lettersOnly(text: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      result += ch;
    }
  }
  return result;
}

function summedLengthOf(scheme: string[]): number {
  let total = 0;
  for (const token of scheme) {
    total += characterCount(token);
  }
  return total;
}

function anchorsOf(scheme: string[]): string {
  let result = '';
  for (const token of scheme) {
    result += firstCodePoint(token);
  }
  return result;
}

function schemeSubelementCount(schemes: string[][]): number {
  let total = 0;
  for (const scheme of schemes) {
    total += scheme.length;
  }
  return total;
}

function generateSymbol(codes: string): string {
  const blocks = codes.split('.');
  let result = '';
  for (const block of blocks) {
    const codepoint = parseInt(block, 16);
    if (!isNaN(codepoint)) {
      if (codepoint <= 0xFFFF) {
        result += String.fromCharCode(codepoint);
      } else {
        const value = codepoint - 0x10000;
        result += String.fromCharCode(0xD800 + (value >> 10), 0xDC00 + (value & 0x3FF));
      }
    }
  }
  return result;
}

