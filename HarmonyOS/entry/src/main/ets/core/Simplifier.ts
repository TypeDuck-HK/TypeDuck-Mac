import { Candidate, CandidateType, CharacterStandard } from './Model';
import { PHRASES } from './Phrases';
import { characterCount, characters } from './StringUtils';

/**
 * Traditional -> Simplified conversion.
 *
 * A per-character table is loaded from the database; phrase-level exceptions
 * are the TypeDuck table in Phrases.ts (derived from upstream CoreIME).
 */
export class Simplifier {
  private t2sMap: Map<number, string>;
  private phrases: Map<string, string> = new Map<string, string>();
  private phraseKeys: string[] = [];

  constructor(t2sMap: Map<number, string>) {
    this.t2sMap = t2sMap;
    for (const pair of PHRASES) {
      if (pair.length === 2) {
        this.phrases.set(pair[0], pair[1]);
      }
    }
    this.phraseKeys = Array.from(this.phrases.keys());
    this.phraseKeys.sort((lhs, rhs) => characterCount(rhs) - characterCount(lhs));
  }

  private t2s(character: string): string {
    const code = character.codePointAt(0);
    if (code === undefined) {
      return character;
    }
    return this.t2sMap.get(code) ?? character;
  }

  private charT2S(character: string): string {
    return this.t2s(character);
  }

  convert(text: string): string {
    const count = characterCount(text);
    if (count === 0) {
      return text;
    }
    if (count === 1) {
      return this.t2s(text);
    }
    if (count === 2) {
      const phrase = this.phrases.get(text);
      if (phrase !== undefined) {
        return phrase;
      }
      return this.mapCharacters(text);
    }
    const phrase = this.phrases.get(text);
    if (phrase !== undefined) {
      return phrase;
    }
    return this.transform(text);
  }

  private mapCharacters(text: string): string {
    let result: string = '';
    for (const character of characters(text)) {
      result += this.charT2S(character);
    }
    return result;
  }

  private transform(text: string): string {
    const one = this.replacePhrase(text, 'W');
    if (one.matched.length === 0) {
      return this.mapCharacters(text);
    }
    const two = this.replacePhrase(one.modified, 'X');
    if (two.matched.length === 0) {
      let transformed: string = '';
      for (const character of characters(two.modified)) {
        transformed += this.t2s(character);
      }
      return transformed.split(one.replacement).join(one.matched);
    }
    const three = this.replacePhrase(two.modified, 'Y');
    if (three.matched.length === 0) {
      let transformed: string = '';
      for (const character of characters(three.modified)) {
        transformed += this.t2s(character);
      }
      return transformed
        .split(one.replacement).join(one.matched)
        .split(two.replacement).join(two.matched);
    }
    const four = this.replacePhrase(three.modified, 'Z');
    if (four.matched.length === 0) {
      let transformed: string = '';
      for (const character of characters(four.modified)) {
        transformed += this.t2s(character);
      }
      return transformed
        .split(one.replacement).join(one.matched)
        .split(two.replacement).join(two.matched)
        .split(three.replacement).join(three.matched);
    }
    let transformed: string = '';
    for (const character of characters(four.modified)) {
      transformed += this.t2s(character);
    }
    return transformed
      .split(one.replacement).join(one.matched)
      .split(two.replacement).join(two.matched)
      .split(three.replacement).join(three.matched)
      .split(four.replacement).join(four.matched);
  }

  private replacePhrase(
    text: string, replacement: string
  ): ReplacementResult {
    const textCount = characterCount(text);
    const keys: string[] = [];
    for (const key of this.phraseKeys) {
      if (characterCount(key) <= textCount) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      if (text.startsWith(key)) {
        const value = this.phrases.get(key);
        if (value !== undefined) {
          return new ReplacementResult(text.split(key).join(replacement), value, replacement);
        }
      }
    }
    for (const key of keys) {
      if (text.indexOf(key) >= 0) {
        const value = this.phrases.get(key);
        if (value !== undefined) {
          return new ReplacementResult(text.split(key).join(replacement), value, replacement);
        }
      }
    }
    return new ReplacementResult(text, '', replacement);
  }
}

export class ReplacementResult {
  modified: string;
  matched: string;
  replacement: string;

  constructor(modified: string, matched: string, replacement: string) {
    this.modified = modified;
    this.matched = matched;
    this.replacement = replacement;
  }
}

export function transformCandidate(candidate: Candidate, standard: CharacterStandard, simplifier: Simplifier): Candidate {
  if (!candidate.isCantonese()) {
    return candidate;
  }
  if (standard === CharacterStandard.Traditional) {
    return candidate;
  }
  const convertedText = simplifier.convert(candidate.text);
  if (convertedText === candidate.text) {
    return candidate;
  }
  return Candidate.create(
    CandidateType.Cantonese,
    convertedText,
    candidate.lexiconText,
    candidate.romanization,
    candidate.input,
    candidate.mark,
    candidate.order,
    candidate.notation,
    candidate.subNotations
  );
}
