export enum KeyboardPage {
  Letters = 0,
  Symbols1 = 1,
  Symbols2 = 2,
  Numbers = 3
}

export class KeySpec {
  label: string;
  kind: string;
  value: string;
  longPress: string;
  width: number;
  functional: boolean;
  accent: boolean;

  constructor(
    label: string, kind: string, value: string,
    width: number = 1, longPress: string = '',
    functional: boolean = false, accent: boolean = false
  ) {
    this.label = label;
    this.kind = kind;
    this.value = value;
    this.width = width;
    this.longPress = longPress;
    this.functional = functional;
    this.accent = accent;
  }
}

function letter(label: string, longPress: string): KeySpec {
  return new KeySpec(label, 'letter', label, 1, longPress, false, false);
}

function digit(label: string): KeySpec {
  return new KeySpec(label, 'digit', label, 1, '', false, false);
}

function symbol(label: string): KeySpec {
  return new KeySpec(label, 'symbol', label, 1, '', false, false);
}

function functional(label: string, kind: string, value: string, width: number): KeySpec {
  return new KeySpec(label, kind, value, width, '', true, false);
}

export function lettersPage(shifted: boolean): KeySpec[][] {
  const firstRow: KeySpec[] = [];
  const firstLetters = 'qwertyuiop'.split('');
  const firstLongPress = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  for (let index = 0; index < firstLetters.length; index++) {
    firstRow.push(letter(shifted ? firstLetters[index].toUpperCase() : firstLetters[index],
      firstLongPress[index]));
  }

  const secondRow: KeySpec[] = [];
  const secondLetters = 'asdfghjkl'.split('');
  const secondLongPress = ['$', '……', '——', '（', '）', '「', '」', '"', '\''];
  for (let index = 0; index < secondLetters.length; index++) {
    secondRow.push(letter(shifted ? secondLetters[index].toUpperCase() : secondLetters[index],
      secondLongPress[index]));
  }

  const thirdRow: KeySpec[] = [];
  thirdRow.push(functional(shifted ? '⇧' : '⇧', 'shift', 'shift', 1.45));
  const thirdLetters = 'zxcvbnm'.split('');
  const thirdLongPress = ['～', '／', '：', '；', '！', '？', '、'];
  for (let index = 0; index < thirdLetters.length; index++) {
    thirdRow.push(letter(shifted ? thirdLetters[index].toUpperCase() : thirdLetters[index],
      thirdLongPress[index]));
  }
  thirdRow.push(functional('⌫', 'backspace', 'backspace', 1.45));

  const fourthRow: KeySpec[] = [
    functional('?123', 'page', 'numbers', 1.45),
    new KeySpec('，', 'punct', 'comma', 0.9, '', true, false),
    new KeySpec('TypeDuck', 'space', 'space', 4.3, '', false, false),
    new KeySpec('。', 'punct', 'period', 0.9, '', true, false),
    functional('⏎', 'enter', 'enter', 1.45)
  ];
  fourthRow[4].accent = true;
  return [firstRow, secondRow, thirdRow, fourthRow];
}

export function numbersPage(): KeySpec[][] {
  return [
    [
      symbol('+'), digit('1'), digit('2'), digit('3'),
      functional('⌫', 'backspace', 'backspace', 1.35)
    ],
    [
      symbol('-'), digit('4'), digit('5'), digit('6'),
      functional('␣', 'space', 'space', 1.35)
    ],
    [
      symbol('*'), digit('7'), digit('8'), digit('9'), symbol('/')
    ],
    [
      functional('ABC', 'page', 'letters', 1.35),
      functional('#+=', 'page', 'symbols1', 1.15),
      digit('0'),
      symbol('.'),
      symbol(',')
    ]
  ];
}

export function symbolsPage1(): KeySpec[][] {
  return [
    [
      digit('1'), digit('2'), digit('3'), digit('4'), digit('5'),
      digit('6'), digit('7'), digit('8'), digit('9'), digit('0')
    ],
    [
      symbol('@'), symbol('#'), symbol('$'), symbol('%'), symbol('&'),
      symbol('*'), symbol('（'), symbol('）'), symbol('-'), symbol('+')
    ],
    [
      symbol('「'), symbol('」'), symbol('、'), symbol('：'), symbol('；'),
      symbol('！'), symbol('？'), symbol('…'), symbol('《'), symbol('》')
    ],
    [
      functional('123', 'page', 'numbers', 1.35),
      new KeySpec('，', 'punct', 'comma', 0.9, '', true, false),
      new KeySpec('空格', 'space', 'space', 4.2, '', false, false),
      new KeySpec('。', 'punct', 'period', 0.9, '', true, false),
      functional('⏎', 'enter', 'enter', 1.35)
    ]
  ];
}

export function symbolsPage2(): KeySpec[][] {
  return [
    [
      symbol('`'), symbol('~'), symbol('\\'), symbol('|'), symbol('^'),
      symbol('<'), symbol('>'), symbol('='), symbol('_'), symbol('·')
    ],
    [
      symbol('['), symbol(']'), symbol('{'), symbol('}'), symbol('〈'),
      symbol('〉'), symbol('‘'), symbol('’'), symbol('“'), symbol('”')
    ],
    [
      symbol('※'), symbol('§'), symbol('¶'), symbol('©'), symbol('®'),
      symbol('™'), symbol('°'), symbol('±'), symbol('×'), symbol('÷')
    ],
    [
      functional('123', 'page', 'numbers', 1.35),
      functional('ABC', 'page', 'letters', 1.15),
      new KeySpec('空格', 'space', 'space', 3.0, '', false, false),
      new KeySpec('。', 'punct', 'period', 0.9, '', true, false),
      functional('⏎', 'enter', 'enter', 1.35)
    ]
  ];
}

export function pageName(page: KeyboardPage): string {
  switch (page) {
    case KeyboardPage.Letters:
      return 'letters';
    case KeyboardPage.Numbers:
      return 'numbers';
    case KeyboardPage.Symbols1:
      return 'symbols1';
    default:
      return 'symbols2';
  }
}

export function pageFromName(name: string): KeyboardPage {
  switch (name) {
    case 'numbers':
      return KeyboardPage.Numbers;
    case 'symbols1':
      return KeyboardPage.Symbols1;
    case 'symbols2':
      return KeyboardPage.Symbols2;
    default:
      return KeyboardPage.Letters;
  }
}
