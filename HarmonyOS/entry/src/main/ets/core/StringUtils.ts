/** Character helpers shared by the segmentation and input engines. */

export const SPACE: string = '\u0020';
export const SEPARATOR: string = '\u0027';
export const FULL_WIDTH_SPACE: string = '\u3000';
export const ZERO_WIDTH_SPACE: string = '\u200B';

export function isTone(ch: string): boolean {
  return ch >= '1' && ch <= '6';
}

export function isSpace(ch: string): boolean {
  return ch === SPACE;
}

export function isSeparator(ch: string): boolean {
  return ch === SEPARATOR;
}

export function isBasicLatinLetter(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

export function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

export function isSpaceOrTone(ch: string): boolean {
  return isSpace(ch) || isTone(ch);
}

export function isSeparatorOrTone(ch: string): boolean {
  return isSeparator(ch) || isTone(ch);
}

export function isSpaceOrSeparatorOrTone(ch: string): boolean {
  return isSpace(ch) || isSeparator(ch) || isTone(ch);
}

/** A subsequence that only contains tone digits (1-6). */
export function tones(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (isTone(ch)) {
      result += ch;
    }
  }
  return result;
}

export function removedTones(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isTone(ch)) {
      result += ch;
    }
  }
  return result;
}

export function removedSpaces(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isSpace(ch)) {
      result += ch;
    }
  }
  return result;
}

export function removedSpacesTones(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isSpaceOrTone(ch)) {
      result += ch;
    }
  }
  return result;
}

export function removedSeparators(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isSeparator(ch)) {
      result += ch;
    }
  }
  return result;
}

export function removedSeparatorsTones(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isSeparatorOrTone(ch)) {
      result += ch;
    }
  }
  return result;
}

export function removedSpacesTonesSeparators(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (!isSpaceOrSeparatorOrTone(ch)) {
      result += ch;
    }
  }
  return result;
}

export function hasSeparators(text: string): boolean {
  return text.indexOf(SEPARATOR) >= 0;
}

export function hasTones(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (isTone(text.charAt(i))) {
      return true;
    }
  }
  return false;
}

/** Convert v/x/q to the tone digits 1/2/3. */
export function toneConverted(text: string): string {
  return text
    .split('vv').join('4')
    .split('xx').join('5')
    .split('qq').join('6')
    .split('v').join('1')
    .split('x').join('2')
    .split('q').join('3');
}

/** Format text with separators and tones for the pre-edit display. */
export function formattedForMark(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    result += isSeparatorOrTone(ch) ? (ch + SPACE) : ch;
  }
  return result.trim();
}

export function spaceSeparated(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    if (i > 0) {
      result += SPACE;
    }
    result += text.charAt(i);
  }
  return result;
}

export function characterCount(text: string): number {
  // Array.from counts Unicode code points, matching Swift's Character count.
  return Array.from(text).length;
}

export function characters(text: string): string[] {
  return Array.from(text);
}

export function prefixByCodePoint(text: string, count: number): string {
  return Array.from(text).slice(0, count).join('');
}

export function dropFirstCodePoint(text: string, count: number): string {
  return Array.from(text).slice(count).join('');
}

export function lastCodePoint(text: string): string {
  const list = Array.from(text);
  return list.length === 0 ? '' : list[list.length - 1];
}

export function firstCodePoint(text: string): string {
  const list = Array.from(text);
  return list.length === 0 ? '' : list[0];
}

/** Full-width conversion used for numbers and Latin characters. */
export function fullWidth(text: string): string {
  let result: string = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x20) {
      result += FULL_WIDTH_SPACE;
    } else if (code >= 0x21 && code <= 0x7E) {
      result += String.fromCharCode(code + 0xFEE0);
    } else {
      result += text.charAt(i);
    }
  }
  return result;
}
