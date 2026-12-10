import { Database } from './Database';
import { stableHash } from './Hash';
import {
  Candidate, SegmentScheme, SegmentationInfo, schemeLength, schemeMark, schemeOrigin
} from './Model';
import {
  characterCount, firstCodePoint, removedSpacesTones, removedTones, spaceSeparated
} from './StringUtils';

/**
 * User input memory.  Stored in a separate writable SQLite database so the
 * bundled read-only lexicon can be replaced on upgrade without losing data.
 */
export class UserLexicon {
  private db: Database;
  private prepared: boolean = false;

  constructor(db: Database) {
    this.db = db;
  }

  async prepare(): Promise<void> {
    if (this.prepared) {
      return;
    }
    await this.db.execute(
      'CREATE TABLE IF NOT EXISTS userlexicontable(' +
      'id INTEGER NOT NULL PRIMARY KEY, frequency INTEGER NOT NULL, ' +
      'word TEXT NOT NULL, romanization TEXT NOT NULL, ' +
      'shortcut INTEGER NOT NULL, ping INTEGER NOT NULL);'
    );
    await this.db.execute(
      'CREATE INDEX IF NOT EXISTS userlexiconpingindex ON userlexicontable(ping);'
    );
    await this.db.execute(
      'CREATE INDEX IF NOT EXISTS userlexiconshortcutindex ON userlexicontable(shortcut);'
    );
    this.prepared = true;
  }

  async handle(candidate: Candidate | undefined): Promise<void> {
    if (candidate === undefined) {
      return;
    }
    await this.prepare();
    const word = candidate.lexiconText;
    const romanization = candidate.romanization;
    const id = stableHash(word + romanization);
    const result = await this.db.query(
      'SELECT frequency FROM userlexicontable WHERE id = ? LIMIT 1;', [id]
    );
    let frequency = 0;
    if (result.rowCount > 0 && result.goToFirstRow()) {
      frequency = result.getLong(0);
    }
    result.close();
    if (frequency > 0) {
      await this.db.execute(
        'UPDATE userlexicontable SET frequency = ? WHERE id = ?;',
        [frequency + 1, id]
      );
    } else {
      await this.db.execute(
        'INSERT INTO userlexicontable (id, frequency, word, romanization, shortcut, ping) ' +
        'VALUES (?, ?, ?, ?, ?, ?);',
        [
          id, 1, word, romanization,
          stableHash(initialsOf(romanization)),
          stableHash(removedSpacesTones(romanization)),
        ]
      );
    }
  }

  async suggest(text: string, segmentation: SegmentationInfo): Promise<Candidate[]> {
    await this.prepare();
    const matches = await this.query(text, text, undefined, false);
    const shortcuts = await this.query(text, text, spaceSeparated(text), true);
    const searches: Candidate[] = [];
    const textCount = characterCount(text);
    for (const scheme of segmentation.schemes) {
      if (schemeLength(scheme) !== textCount) {
        continue;
      }
      const pingText = schemeOrigin(scheme);
      const matched = await this.query(pingText, text, undefined, false);
      const text2mark = schemeMark(scheme);
      const syllables = schemeTokensJoined(scheme);
      for (const item of matched) {
        if (item.mark === syllables) {
          searches.push(Candidate.cantonese(
            item.text, item.romanization, item.input, text2mark, -1
          ));
        }
      }
    }
    return matches.concat(shortcuts, searches);
  }

  private async query(
    text: string, input: string, mark: string | undefined, isShortcut: boolean
  ): Promise<Candidate[]> {
    const code = isShortcut
      ? stableHash(text.split('y').join('j'))
      : stableHash(text);
    const column = isShortcut ? 'shortcut' : 'ping';
    const result = await this.db.query(
      `SELECT word, romanization FROM userlexicontable WHERE ${column} = ? ` +
      'ORDER BY frequency DESC LIMIT 5;',
      [code]
    );
    const candidates: Candidate[] = [];
    if (result.rowCount > 0 && result.goToFirstRow()) {
      do {
        const word = result.getString(0);
        const romanization = result.getString(1);
        const candidateMark = mark ?? removedTones(romanization);
        candidates.push(Candidate.cantonese(
          word, romanization, input, candidateMark, -1
        ));
      } while (result.goToNextRow());
    }
    result.close();
    return candidates;
  }

  async removeItem(candidate: Candidate): Promise<void> {
    await this.prepare();
    const id = stableHash(candidate.lexiconText + candidate.romanization);
    await this.db.execute('DELETE FROM userlexicontable WHERE id = ?;', [id]);
  }

  async deleteAll(): Promise<void> {
    await this.prepare();
    await this.db.execute('DELETE FROM userlexicontable;');
  }
}

function initialsOf(romanization: string): string {
  let result = '';
  for (const part of romanization.split(' ')) {
    const first = firstCodePoint(part);
    if (first.length > 0) {
      result += first;
    }
  }
  return result;
}

function schemeTokensJoined(scheme: SegmentScheme): string {
  const parts: string[] = [];
  for (const token of scheme) {
    parts.push(token.origin);
  }
  return parts.join('\u0020');
}
