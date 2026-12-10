import { NodeDatabase } from './NodeDatabase';
import { Settings } from '../entry/src/main/ets/core/Settings';
import { TypeDuckEngine } from '../entry/src/main/ets/core/TypeDuckEngine';
import { InputSession, SessionListener } from '../entry/src/main/ets/core/InputSession';
import { Candidate, CharacterStandard } from '../entry/src/main/ets/core/Model';
import { PunctuationKey } from '../entry/src/main/ets/core/Punctuation';

class FakeListener implements SessionListener {
  committed: string[] = [];
  deleted: number = 0;
  preview: string = '';
  updates: number = 0;
  settingsSaves: number = 0;
  hidden: number = 0;
  openedSettings: number = 0;
  switched: number = 0;

  commitText(text: string): void {
    this.committed.push(text);
  }
  deleteBackward(): void {
    this.deleted++;
  }
  sendEnter(): void {
    this.committed.push('[ENTER]');
  }
  setPreview(text: string): void {
    this.preview = text;
  }
  clearPreview(): void {
    this.preview = '';
  }
  updateUI(): void {
    this.updates++;
  }
  hideKeyboard(): void {
    this.hidden++;
  }
  openSettings(): void {
    this.openedSettings++;
  }
  switchInputMethod(): void {
    this.switched++;
  }
  settingsChanged(): void {
    this.settingsSaves++;
  }
  notify(message: string): void {
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  const settings = new Settings();
  const mainDb = new NodeDatabase('entry/src/main/resources/rawfile/imedb.sqlite3', true);
  const userDb = new NodeDatabase('tests/userlexicon.session.sqlite3', false);
  const engine = new TypeDuckEngine(mainDb, userDb, settings);
  await engine.initialize();
  const session = new InputSession(engine, settings);
  const listener = new FakeListener();
  session.setListener(listener);

  for (const letter of 'neihou'.split('')) {
    session.insertLetter(letter);
  }
  await sleep(120);
  console.log('buffer:', session.getBuffer(), 'mark:', session.getMark());
  console.log('candidates:', session.getDisplayCandidates().map((item) => item.candidate.text).join(' '));
  if (session.getDisplayCandidates().length === 0) {
    throw new Error('no candidates for neihou');
  }
  const first = session.getDisplayCandidates()[0].candidate;
  session.pressSpace();
  console.log('committed:', listener.committed);
  if (listener.committed[0] !== first.text) {
    throw new Error('space did not commit first candidate');
  }

  session.clearBuffer();
  for (const letter of 'siv'.split('')) {
    session.insertLetter(letter);
  }
  await sleep(120);
  const toneCandidates = session.getDisplayCandidates();
  console.log('siv:', toneCandidates.map((item) => item.candidate.romanization).join(','));
  if (toneCandidates.some((item) => item.candidate.romanization.indexOf('1') < 0)) {
    throw new Error('tone filtering failed');
  }

  session.clearBuffer();
  for (const letter of 'si'.split('')) {
    session.insertLetter(letter);
  }
  await sleep(120);
  session.pressNumber(1, false, false);
  console.log('number commit:', listener.committed[listener.committed.length - 1]);

  session.clearBuffer();
  const deletionsBefore = listener.deleted;
  session.pressSpace();
  session.pressSpace();
  console.log('double space after 時:', listener.committed[listener.committed.length - 1],
    'deleted:', listener.deleted - deletionsBefore);
  if (listener.committed[listener.committed.length - 1] !== '。') {
    throw new Error('double space after a letter did not produce a full stop');
  }
  if (listener.deleted === deletionsBefore) {
    throw new Error('double space did not remove the extra space');
  }
  session.pressSpace();
  session.pressSpace();
  session.pressSpace();
  const spaceTail = listener.committed.slice(-3);
  console.log('consecutive spaces:', JSON.stringify(spaceTail));
  if (spaceTail[0] !== ' ' || spaceTail[1] !== ' ' || spaceTail[2] !== ' ') {
    throw new Error('consecutive spaces should stay spaces');
  }

  session.clearBuffer();
  for (const letter of '`lmukdaan'.split('')) {
    session.insertLetter(letter);
  }
  await sleep(200);
  console.log('reverse:', session.getDisplayCandidates().slice(0, 5).map((item) => item.candidate.text + '/' + item.candidate.romanization).join(', '));

  session.clearBuffer();
  session.toggleCharacterStandard();
  console.log('standard:', settings.characterStandard === CharacterStandard.Simplified ? 'simplified' : 'traditional');
  session.togglePunctuationForm();
  console.log('punctuation:', settings.punctuationForm);

  session.openOptions();
  session.handleOptions(1);
  console.log('options simplified:', settings.characterStandard === CharacterStandard.Simplified);

  session.clearBuffer();
  session.pressPunctuation(PunctuationKey.comma, false);
  console.log('comma:', listener.committed[listener.committed.length - 1]);

  console.log('updates:', listener.updates, 'preview:', listener.preview);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
