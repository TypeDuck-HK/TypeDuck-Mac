import { Candidate } from './Model';
import { FULL_WIDTH_SPACE } from './StringUtils';

const HALF_WIDTH: string = '半形';
const FULL_WIDTH: string = '全形';

export class PunctuationSymbol {
  symbol: string;
  comment: string;
  secondaryComment: string;

  constructor(symbol: string, comment: string = '', secondaryComment: string = '') {
    this.symbol = symbol;
    this.comment = comment;
    this.secondaryComment = secondaryComment;
  }
}

export class PunctuationKey {
  keyText: string;
  shiftingKeyText: string;
  instantSymbol: string;
  instantShiftingSymbol: string;
  symbols: PunctuationSymbol[];
  shiftingSymbols: PunctuationSymbol[];

  constructor(
    keyText: string,
    shiftingKeyText: string,
    instantSymbol: string,
    instantShiftingSymbol: string,
    symbols: PunctuationSymbol[],
    shiftingSymbols: PunctuationSymbol[]
  ) {
    this.keyText = keyText;
    this.shiftingKeyText = shiftingKeyText;
    this.instantSymbol = instantSymbol;
    this.instantShiftingSymbol = instantShiftingSymbol;
    this.symbols = symbols;
    this.shiftingSymbols = shiftingSymbols;
  }

  static punctuationCandidates(text: string): Candidate[] {
    let symbols: PunctuationSymbol[] = [];
    if (text === PunctuationKey.comma.shiftingKeyText) {
      symbols = PunctuationKey.comma.shiftingSymbols;
    } else if (text === PunctuationKey.period.shiftingKeyText) {
      symbols = PunctuationKey.period.shiftingSymbols;
    } else if (text === PunctuationKey.slash.keyText) {
      symbols = PunctuationKey.slash.symbols;
    } else if (text === PunctuationKey.quote.keyText) {
      symbols = PunctuationKey.quote.symbols;
    } else if (text === PunctuationKey.quote.shiftingKeyText) {
      symbols = PunctuationKey.quote.shiftingSymbols;
    } else if (text === PunctuationKey.bracketLeft.shiftingKeyText) {
      symbols = PunctuationKey.bracketLeft.shiftingSymbols;
    } else if (text === PunctuationKey.bracketRight.shiftingKeyText) {
      symbols = PunctuationKey.bracketRight.shiftingSymbols;
    } else if (text === PunctuationKey.backSlash.shiftingKeyText) {
      symbols = PunctuationKey.backSlash.shiftingSymbols;
    } else if (text === PunctuationKey.backquote.keyText) {
      symbols = PunctuationKey.backquote.symbols;
    } else if (text === PunctuationKey.backquote.shiftingKeyText) {
      symbols = PunctuationKey.backquote.shiftingSymbols;
    } else if (text === PunctuationKey.number2Two.shiftingKeyText) {
      symbols = PunctuationKey.number2Two.shiftingSymbols;
    } else if (text === PunctuationKey.number3Three.shiftingKeyText) {
      symbols = PunctuationKey.number3Three.shiftingSymbols;
    } else if (text === PunctuationKey.number4Four.shiftingKeyText) {
      symbols = PunctuationKey.number4Four.shiftingSymbols;
    } else if (text === PunctuationKey.number5Five.shiftingKeyText) {
      symbols = PunctuationKey.number5Five.shiftingSymbols;
    } else if (text === PunctuationKey.number6Six.shiftingKeyText) {
      symbols = PunctuationKey.number6Six.shiftingSymbols;
    } else if (text === PunctuationKey.number7Seven.shiftingKeyText) {
      symbols = PunctuationKey.number7Seven.shiftingSymbols;
    } else if (text === PunctuationKey.number8Eight.shiftingKeyText) {
      symbols = PunctuationKey.number8Eight.shiftingSymbols;
    }
    const candidates: Candidate[] = [];
    for (const item of symbols) {
      candidates.push(Candidate.compose(
        item.symbol, item.comment, item.secondaryComment, text
      ));
    }
    return candidates;
  }

  static shiftingBufferText(number: number): string | undefined {
    switch (number) {
      case 2: return PunctuationKey.number2Two.shiftingKeyText;
      case 3: return PunctuationKey.number3Three.shiftingKeyText;
      case 4: return PunctuationKey.number4Four.shiftingKeyText;
      case 5: return PunctuationKey.number5Five.shiftingKeyText;
      case 6: return PunctuationKey.number6Six.shiftingKeyText;
      case 7: return PunctuationKey.number7Seven.shiftingKeyText;
      case 8: return PunctuationKey.number8Eight.shiftingKeyText;
      default: return undefined;
    }
  }

  static numberKeyShiftingSymbol(number: number): string {
    switch (number) {
      case 0: return ')';
      case 1: return '!';
      case 2: return '@';
      case 3: return '#';
      case 4: return '$';
      case 5: return '%';
      case 6: return '^';
      case 7: return '&';
      case 8: return '*';
      case 9: return '(';
      default: return '';
    }
  }

  static numberKeyShiftingCantoneseSymbol(number: number): string {
    switch (number) {
      case 0: return '）';
      case 1: return '！';
      case 2: return '@';
      case 3: return '#';
      case 4: return '$';
      case 5: return '%';
      case 6: return '……';
      case 7: return '&';
      case 8: return '*';
      case 9: return '（';
      default: return '';
    }
  }

  static readonly comma: PunctuationKey = new PunctuationKey(
    ',', '<', '，', '',
    [new PunctuationSymbol('，')],
    [
      new PunctuationSymbol('《'),
      new PunctuationSymbol('〈'),
      new PunctuationSymbol('<', HALF_WIDTH),
      new PunctuationSymbol('＜', FULL_WIDTH),
      new PunctuationSymbol(',', '半形逗號'),
    ]
  );

  static readonly period: PunctuationKey = new PunctuationKey(
    '.', '>', '。', '',
    [new PunctuationSymbol('。')],
    [
      new PunctuationSymbol('》'),
      new PunctuationSymbol('〉'),
      new PunctuationSymbol('>', HALF_WIDTH),
      new PunctuationSymbol('＞', FULL_WIDTH),
      new PunctuationSymbol('｡', '半形句號'),
      new PunctuationSymbol('.', '英文句點'),
      new PunctuationSymbol('．', '全形英文句點'),
    ]
  );

  static readonly slash: PunctuationKey = new PunctuationKey(
    '/', '?', '', '？',
    [
      new PunctuationSymbol('/', HALF_WIDTH),
      new PunctuationSymbol('／', FULL_WIDTH),
      new PunctuationSymbol('÷'),
      new PunctuationSymbol('≠'),
      new PunctuationSymbol('?', HALF_WIDTH),
      new PunctuationSymbol('!', HALF_WIDTH),
      new PunctuationSymbol(FULL_WIDTH_SPACE, '全形空格'),
    ],
    [new PunctuationSymbol('？')]
  );

  static readonly semicolon: PunctuationKey = new PunctuationKey(
    ';', ':', '；', '：',
    [new PunctuationSymbol('；')], [new PunctuationSymbol('：')]
  );

  static readonly quote: PunctuationKey = new PunctuationKey(
    '\'', '"', '', '',
    [
      new PunctuationSymbol('\'', HALF_WIDTH, 'U+0027'),
      new PunctuationSymbol('＇', FULL_WIDTH, 'U+FF07'),
      new PunctuationSymbol('‘', '左', 'U+2018'),
      new PunctuationSymbol('’', '右', 'U+2019'),
      new PunctuationSymbol('`', '重音符', 'U+0060'),
      new PunctuationSymbol('｀', '全形重音符', 'U+FF40'),
    ],
    [
      new PunctuationSymbol('"', HALF_WIDTH, 'U+0022'),
      new PunctuationSymbol('＂', FULL_WIDTH, 'U+FF02'),
      new PunctuationSymbol('“', '左', 'U+201C'),
      new PunctuationSymbol('”', '右', 'U+201D'),
      new PunctuationSymbol(';', '半形分號'),
      new PunctuationSymbol(':', '半形冒號'),
    ]
  );

  static readonly bracketLeft: PunctuationKey = new PunctuationKey(
    '[', '{', '「', '',
    [new PunctuationSymbol('「')],
    [
      new PunctuationSymbol('『'),
      new PunctuationSymbol('【'),
      new PunctuationSymbol('〖'),
      new PunctuationSymbol('〔'),
      new PunctuationSymbol('[', HALF_WIDTH),
      new PunctuationSymbol('［', FULL_WIDTH),
      new PunctuationSymbol('{', HALF_WIDTH),
      new PunctuationSymbol('｛', FULL_WIDTH),
    ]
  );

  static readonly bracketRight: PunctuationKey = new PunctuationKey(
    ']', '}', '」', '',
    [new PunctuationSymbol('」')],
    [
      new PunctuationSymbol('』'),
      new PunctuationSymbol('】'),
      new PunctuationSymbol('〗'),
      new PunctuationSymbol('〕'),
      new PunctuationSymbol(']', HALF_WIDTH),
      new PunctuationSymbol('］', FULL_WIDTH),
      new PunctuationSymbol('}', HALF_WIDTH),
      new PunctuationSymbol('｝', FULL_WIDTH),
    ]
  );

  static readonly backSlash: PunctuationKey = new PunctuationKey(
    '\\', '|', '、', '',
    [new PunctuationSymbol('、')],
    [
      new PunctuationSymbol('|', HALF_WIDTH),
      new PunctuationSymbol('｜', FULL_WIDTH),
      new PunctuationSymbol('\\', HALF_WIDTH),
      new PunctuationSymbol('＼', FULL_WIDTH),
      new PunctuationSymbol('､', '半形頓號'),
    ]
  );

  static readonly backquote: PunctuationKey = new PunctuationKey(
    '`', '~', '', '',
    [
      new PunctuationSymbol('`', '重音符', 'U+0060'),
      new PunctuationSymbol('｀', '全形重音符', 'U+FF40'),
      new PunctuationSymbol('·', '間隔號', 'U+00B7'),
      new PunctuationSymbol('•', '項目符號', 'U+2022'),
      new PunctuationSymbol('‧', '連字點', 'U+2027'),
      new PunctuationSymbol('･', '半形中點', 'U+FF65'),
      new PunctuationSymbol('・', '全形中點', 'U+30FB'),
    ],
    [
      new PunctuationSymbol('~', HALF_WIDTH),
      new PunctuationSymbol('～', FULL_WIDTH),
      new PunctuationSymbol('≈'),
    ]
  );

  static readonly minus: PunctuationKey = new PunctuationKey(
    '-', '_', '-', '——',
    [new PunctuationSymbol('-')], [new PunctuationSymbol('——')]
  );

  static readonly equal: PunctuationKey = new PunctuationKey(
    '=', '+', '=', '+',
    [new PunctuationSymbol('=')], [new PunctuationSymbol('+')]
  );

  static readonly number1One: PunctuationKey = new PunctuationKey(
    '1', '!', '1', '！',
    [new PunctuationSymbol('1')], [new PunctuationSymbol('！')]
  );

  static readonly number2Two: PunctuationKey = new PunctuationKey(
    '2', '@', '2', '',
    [new PunctuationSymbol('2')],
    [
      new PunctuationSymbol('@'),
      new PunctuationSymbol('＠', FULL_WIDTH),
      new PunctuationSymbol('©'),
      new PunctuationSymbol('®'),
    ]
  );

  static readonly number3Three: PunctuationKey = new PunctuationKey(
    '3', '#', '3', '',
    [new PunctuationSymbol('3')],
    [
      new PunctuationSymbol('#'),
      new PunctuationSymbol('＃', FULL_WIDTH),
    ]
  );

  static readonly number4Four: PunctuationKey = new PunctuationKey(
    '4', '$', '4', '',
    [new PunctuationSymbol('4')],
    [
      new PunctuationSymbol('$'),
      new PunctuationSymbol('＄', FULL_WIDTH),
      new PunctuationSymbol('€'),
      new PunctuationSymbol('£'),
      new PunctuationSymbol('¥'),
      new PunctuationSymbol('￥', FULL_WIDTH),
      new PunctuationSymbol('₩'),
      new PunctuationSymbol('₽'),
      new PunctuationSymbol('¢'),
    ]
  );

  static readonly number5Five: PunctuationKey = new PunctuationKey(
    '5', '%', '5', '',
    [new PunctuationSymbol('5')],
    [
      new PunctuationSymbol('%'),
      new PunctuationSymbol('％', FULL_WIDTH),
      new PunctuationSymbol('‰'),
      new PunctuationSymbol('‱'),
      new PunctuationSymbol('°'),
      new PunctuationSymbol('℃'),
      new PunctuationSymbol('℉'),
    ]
  );

  static readonly number6Six: PunctuationKey = new PunctuationKey(
    '6', '^', '6', '',
    [new PunctuationSymbol('6')],
    [
      new PunctuationSymbol('^'),
      new PunctuationSymbol('＾', FULL_WIDTH),
      new PunctuationSymbol('……'),
      new PunctuationSymbol('…'),
    ]
  );

  static readonly number7Seven: PunctuationKey = new PunctuationKey(
    '7', '&', '7', '',
    [new PunctuationSymbol('7')],
    [
      new PunctuationSymbol('&'),
      new PunctuationSymbol('＆', FULL_WIDTH),
    ]
  );

  static readonly number8Eight: PunctuationKey = new PunctuationKey(
    '8', '*', '8', '',
    [new PunctuationSymbol('8')],
    [
      new PunctuationSymbol('*'),
      new PunctuationSymbol('＊', FULL_WIDTH),
      new PunctuationSymbol('×', '乘號'),
      new PunctuationSymbol('·', '間隔號'),
    ]
  );

  static readonly number9Nine: PunctuationKey = new PunctuationKey(
    '9', '(', '9', '（',
    [new PunctuationSymbol('9')], [new PunctuationSymbol('（')]
  );

  static readonly number0Zero: PunctuationKey = new PunctuationKey(
    '0', ')', '0', '）',
    [new PunctuationSymbol('0')], [new PunctuationSymbol('）')]
  );
}
