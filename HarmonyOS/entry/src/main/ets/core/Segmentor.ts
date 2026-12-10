import { stableHash } from './Hash';
import { SegmentScheme, SegmentToken, SegmentationInfo, schemeLength } from './Model';
import {
  characterCount, dropFirstCodePoint, isSeparatorOrTone, prefixByCodePoint
} from './StringUtils';

/**
 * Jyutping segmentation.
 *
 * A syllable table is loaded once at startup (about 1,100 rows), so this class
 * is synchronous and very cheap after initialisation.
 */
export class Segmentor {
  private syllableMap: Map<number, SegmentToken>;
  private cache: Map<number, SegmentScheme[]> = new Map<number, SegmentScheme[]>();
  private maxCacheCount: number = 1000;

  constructor(syllableMap: Map<number, SegmentToken>) {
    this.syllableMap = syllableMap;
  }

  private match(text: string): SegmentToken | undefined {
    return this.syllableMap.get(stableHash(text));
  }

  private splitLeading(text: string): SegmentToken[] {
    const maxLength = Math.min(characterCount(text), 6);
    const tokens: SegmentToken[] = [];
    for (let length = maxLength; length >= 1; length--) {
      const token = this.match(prefixByCodePoint(text, length));
      if (token !== undefined) {
        tokens.push(token);
      }
    }
    return tokens;
  }

  private isValid(scheme: SegmentScheme): boolean {
    let originText: string = '';
    let tokenText: string = '';
    for (const token of scheme) {
      originText += token.origin;
      tokenText += token.text;
    }
    const originNumber = countMatches(originText, 'aa(m|ng)');
    if (originNumber === 0) {
      return true;
    }
    const tokenNumber = countMatches(tokenText, 'aa(m|ng)');
    return tokenNumber > 0 && originNumber === tokenNumber;
  }

  private split(text: string): SegmentScheme[] {
    const leadingTokens = this.splitLeading(text);
    if (leadingTokens.length === 0) {
      return [];
    }
    const textCount = characterCount(text);
    let segmentation: SegmentScheme[] = [];
    for (const token of leadingTokens) {
      segmentation.push([token]);
    }
    let previousSubelementCount = tokenCountOf(segmentation);
    let shouldContinue = true;
    while (shouldContinue) {
      const additions: SegmentScheme[] = [];
      for (const scheme of segmentation) {
        const length = schemeLength(scheme);
        if (length >= textCount) {
          continue;
        }
        const tailText = dropFirstCodePoint(text, length);
        const tailTokens = this.splitLeading(tailText);
        if (tailTokens.length === 0) {
          continue;
        }
        for (const token of tailTokens) {
          const extended: SegmentScheme = [];
          for (const item of scheme) {
            extended.push(item);
          }
          extended.push(token);
          additions.push(extended);
        }
      }
      for (const addition of additions) {
        segmentation.push(addition);
      }
      segmentation = uniquedSchemes(segmentation);
      const currentSubelementCount = tokenCountOf(segmentation);
      if (currentSubelementCount !== previousSubelementCount) {
        previousSubelementCount = currentSubelementCount;
      } else {
        shouldContinue = false;
      }
    }
    const valid: SegmentScheme[] = [];
    for (const scheme of segmentation) {
      if (this.isValid(scheme)) {
        valid.push(scheme);
      }
    }
    valid.sort((lhs, rhs) => {
      const lhsLength = schemeLength(lhs);
      const rhsLength = schemeLength(rhs);
      if (lhsLength === rhsLength) {
        return lhs.length - rhs.length;
      }
      return rhsLength - lhsLength;
    });
    return valid;
  }

  segment(text: string): SegmentationInfo {
    const info = new SegmentationInfo();
    const count = characterCount(text);
    if (count === 0) {
      return info;
    }
    if (count === 1) {
      switch (text) {
        case 'a':
          info.schemes = [[new SegmentToken('a', 'aa')]];
          return info;
        case 'o':
          info.schemes = [[new SegmentToken('o', 'o')]];
          return info;
        case 'm':
          info.schemes = [[new SegmentToken('m', 'm')]];
          return info;
        default:
          return info;
      }
    }
    if (text === 'mama') {
      info.schemes = [[new SegmentToken('ma', 'maa'), new SegmentToken('ma', 'maa')]];
      return info;
    }
    if (text === 'mami') {
      info.schemes = [[new SegmentToken('ma', 'maa'), new SegmentToken('mi', 'mi')]];
      return info;
    }
    let rawText: string = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text.charAt(i);
      if (!isSeparatorOrTone(ch)) {
        rawText += ch;
      }
    }
    const key = stableHash(rawText);
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      info.schemes = cached;
      return info;
    }
    const segmented = this.split(rawText);
    if (this.cache.size > this.maxCacheCount) {
      this.cache.clear();
    }
    this.cache.set(key, segmented);
    info.schemes = segmented;
    return info;
  }
}

function tokenCountOf(segmentation: SegmentScheme[]): number {
  let total = 0;
  for (const scheme of segmentation) {
    total += scheme.length;
  }
  return total;
}

function schemeKey(scheme: SegmentScheme): string {
  const parts: string[] = [];
  for (const token of scheme) {
    parts.push(token.text);
    parts.push(token.origin);
  }
  return parts.join('\u0001');
}

function uniquedSchemes(segmentation: SegmentScheme[]): SegmentScheme[] {
  const seen: Set<string> = new Set<string>();
  const result: SegmentScheme[] = [];
  for (const scheme of segmentation) {
    const key = schemeKey(scheme);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(scheme);
    }
  }
  return result;
}

function countMatches(text: string, pattern: string): number {
  // Only the fixed pattern aa(m|ng) is required by the upstream algorithm.
  let count = 0;
  let index = 0;
  while (index < text.length) {
    const next = text.indexOf('aa', index);
    if (next < 0) {
      break;
    }
    if (text.startsWith('m', next + 2) || text.startsWith('ng', next + 2)) {
      count++;
    }
    index = next + 2;
  }
  return count;
}
