import { stableHash } from './Hash';
import { characterCount, dropFirstCodePoint, prefixByCodePoint } from './StringUtils';

/** Mandarin pinyin segmentation used by the pinyin reverse-lookup feature. */
export class PinyinSegmentor {
  private syllables: Set<number>;

  constructor(syllableCodes: Iterable<number>) {
    this.syllables = new Set<number>();
    for (const code of syllableCodes) {
      this.syllables.add(code);
    }
  }

  private match(text: string): string | undefined {
    const code = stableHash(text);
    return this.syllables.has(code) ? text : undefined;
  }

  segment(text: string): string[][] {
    const count = characterCount(text);
    if (count === 0) {
      return [];
    }
    if (count === 1) {
      if (text === 'a' || text === 'o' || text === 'e') {
        return [[text]];
      }
      return [];
    }
    return this.split(text);
  }

  private split(text: string): string[][] {
    const leading = this.splitLeading(text);
    if (leading.length === 0) {
      return [];
    }
    const textCount = characterCount(text);
    let segmentation: string[][] = [];
    for (const token of leading) {
      segmentation.push([token]);
    }
    let previous = subelementCount(segmentation);
    let shouldContinue = true;
    while (shouldContinue) {
      const additions: string[][] = [];
      for (const scheme of segmentation) {
        const length = summedLength(scheme);
        if (length >= textCount) {
          continue;
        }
        const tail = dropFirstCodePoint(text, length);
        const tokens = this.splitLeading(tail);
        for (const token of tokens) {
          const extended: string[] = [];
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
      segmentation = uniqued(segmentation);
      const current = subelementCount(segmentation);
      if (current !== previous) {
        previous = current;
      } else {
        shouldContinue = false;
      }
    }
    segmentation.sort((lhs, rhs) => {
      const lhsLength = summedLength(lhs);
      const rhsLength = summedLength(rhs);
      if (lhsLength === rhsLength) {
        return lhs.length - rhs.length;
      }
      return rhsLength - lhsLength;
    });
    return segmentation;
  }

  private splitLeading(text: string): string[] {
    const maxLength = Math.min(characterCount(text), 6);
    const result: string[] = [];
    for (let length = maxLength; length >= 1; length--) {
      const token = this.match(prefixByCodePoint(text, length));
      if (token !== undefined) {
        result.push(token);
      }
    }
    return result;
  }
}

function summedLength(scheme: string[]): number {
  let total = 0;
  for (const token of scheme) {
    total += characterCount(token);
  }
  return total;
}

function subelementCount(segmentation: string[][]): number {
  let total = 0;
  for (const scheme of segmentation) {
    total += scheme.length;
  }
  return total;
}

function uniqued(segmentation: string[][]): string[][] {
  const seen: Set<string> = new Set<string>();
  const result: string[][] = [];
  for (const scheme of segmentation) {
    const key = scheme.join('\u0001');
    if (!seen.has(key)) {
      seen.add(key);
      result.push(scheme);
    }
  }
  return result;
}
