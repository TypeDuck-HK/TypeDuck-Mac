import { NodeDatabase } from './NodeDatabase';
import { Settings } from '../entry/src/main/ets/core/Settings';
import { TypeDuckEngine } from '../entry/src/main/ets/core/TypeDuckEngine';
import { toneConverted } from '../entry/src/main/ets/core/StringUtils';

async function main(): Promise<void> {
  const mainDb = new NodeDatabase('entry/src/main/resources/rawfile/imedb.sqlite3', true);
  const userDb = new NodeDatabase('tests/userlexicon.test.sqlite3', false);
  const settings = new Settings();
  settings.emojiSuggestions = true;
  const engine = new TypeDuckEngine(mainDb, userDb, settings);
  await engine.initialize();

  const cases = ['si', 'siv', 'mama', 'dlpou', 'neihou', 'mukdaan', 'sik6 faan6', 'aa3'];
  for (const text of cases) {
    const converted = toneConverted(text);
    const seg = engine.segmentation(converted.replace(/[1-6]/g, ''));
    const candidates = await engine.suggest(converted, false);
    console.log(`\n=== ${text} ===`);
    console.log('segments:', JSON.stringify(seg.schemes.map((scheme) => scheme.map((token) => `${token.text}/${token.origin}`))));
    console.log(candidates.slice(0, 8).map((candidate) => `${candidate.text} [${candidate.romanization}] mark=${candidate.mark} input=${candidate.input} order=${candidate.order}`).join('\n'));
  }

  const prefixCases = [
    { text: 'ko', expected: '可惱也' },
    { text: 'kaat', expected: '卡' },
    { text: 'pe', expected: '啤' }
  ];
  for (const item of prefixCases) {
    const candidates = await engine.suggest(item.text, false);
    console.log(`prefix ${item.text}:`, candidates.slice(0, 4).map((c) => `${c.text}[${c.romanization}]`).join(' '));
    if (candidates.length === 0 || candidates[0].text !== item.expected) {
      throw new Error(`prefix ${item.text} should start with ${item.expected}`);
    }
  }

  const reverse = await engine.cangjieReverseLookup('d', settings.cangjieVariant);
  console.log('\ncangjie reverse d:', reverse.slice(0, 10).map((c) => `${c.text} ${c.romanization}`).join(', '));

  const structure = await engine.structureReverseLookup(
    'mukdaan', '`lmukdaan', engine.segmentation('mukdaan')
  );
  console.log('structure mukdaan:', structure.slice(0, 10).map((c) => `${c.text} ${c.romanization}`).join(', '));

  const emoji = await engine.suggest('siu3', true);
  console.log('emoji siu3:', emoji.slice(0, 8).map((c) => `${c.text} ${c.romanization}`).join(', '));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
