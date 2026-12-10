import { NodeDatabase } from './NodeDatabase';
import { Settings } from '../entry/src/main/ets/core/Settings';
import { TypeDuckEngine } from '../entry/src/main/ets/core/TypeDuckEngine';
import { CharacterStandard } from '../entry/src/main/ets/core/Model';
import { toneConverted } from '../entry/src/main/ets/core/StringUtils';
import * as fs from 'node:fs';

async function main(): Promise<void> {
  const settings = new Settings();
  const engine = new TypeDuckEngine(
    new NodeDatabase('entry/src/main/resources/rawfile/imedb.sqlite3', true),
    new NodeDatabase('tests/userlexicon.quality.sqlite3', false),
    settings
  );
  await engine.initialize();

  const cases = ['neihou', 'sik6faan6', 'mukdaan', 'hoenggong', 'jyutping', 'dak1', 'siv', 'si'];
  const report: Record<string, unknown> = {};
  for (const text of cases) {
    const candidates = await engine.suggest(toneConverted(text), false);
    report[text] = candidates.slice(0, 10).map((c) => ({
      text: c.text,
      romanization: c.romanization,
      mark: c.mark,
      input: c.input,
      order: c.order
    }));
  }

  settings.characterStandard = CharacterStandard.Simplified;
  report.simplified = (await engine.suggest('sik6faan6', false)).slice(0, 5).map((c) => c.text);

  const structure = await engine.structureReverseLookup('mukdaan', '`lmukdaan', engine.segmentation('mukdaan'));
  report.structure = structure.slice(0, 10).map((c) => c.text + '/' + c.romanization);

  const cangjie = await engine.cangjieReverseLookup('d', settings.cangjieVariant);
  report.cangjieD = cangjie.slice(0, 10).map((c) => c.text + '/' + c.romanization);

  const stroke = await engine.strokeReverseLookup('w');
  report.strokeW = stroke.slice(0, 10).map((c) => c.text + '/' + c.romanization);

  fs.writeFileSync('tests/quality-report.json', JSON.stringify(report, null, 2), 'utf-8');
  console.log('written tests/quality-report.json');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
