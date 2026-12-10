import { NodeDatabase } from './NodeDatabase';
import { Settings } from '../entry/src/main/ets/core/Settings';
import { TypeDuckEngine } from '../entry/src/main/ets/core/TypeDuckEngine';
import { InputSession, SessionListener } from '../entry/src/main/ets/core/InputSession';

class Listener implements SessionListener {
  last: string = '';
  commitText(text: string): void { this.last = text; }
  deleteBackward(): void {}
  sendEnter(): void {}
  setPreview(text: string): void {}
  clearPreview(): void {}
  updateUI(): void {}
  hideKeyboard(): void {}
  openSettings(): void {}
  switchInputMethod(): void {}
  settingsChanged(): void {}
  notify(message: string): void {}
}

async function type(session: InputSession, text: string): Promise<void> {
  for (const letter of text.split('')) {
    session.insertLetter(letter);
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
}

async function main(): Promise<void> {
  const settings = new Settings();
  const userDb = new NodeDatabase(':memory:', false);
  const engine = new TypeDuckEngine(
    new NodeDatabase('entry/src/main/resources/rawfile/imedb.sqlite3', true),
    userDb, settings
  );
  await engine.initialize();
  const session = new InputSession(engine, settings);
  session.setListener(new Listener());

  await type(session, 'neihou');
  session.pressSpace();
  await new Promise((resolve) => setTimeout(resolve, 100));

  await type(session, 'neihou');
  const candidates = session.getDisplayCandidates();
  console.log('after learning:', candidates.slice(0, 4).map((item) => ({
    text: item.candidate.text,
    order: item.candidate.order
  })));
  if (candidates[0].candidate.order >= 0) {
    throw new Error('learned candidate was not ranked first');
  }
  console.log('memory ok');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
