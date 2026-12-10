/**
 * TypeDuck HarmonyOS 移植 — 由 Keenran Lee 移植到 ArkTS / ArkUI。
 * Ported to HarmonyOS by Keenran Lee.
 */
import {
  Candidate, CandidateType, CharacterForm, CharacterStandard, CangjieVariant,
  DisplayCandidate, InputMethodMode, PunctuationForm, SegmentationInfo, schemeLength
} from './Model';
import { PunctuationKey } from './Punctuation';
import { Settings } from './Settings';
import { TypeDuckEngine } from './TypeDuckEngine';
import {
  characterCount, characters, dropFirstCodePoint, firstCodePoint, formattedForMark,
  FULL_WIDTH_SPACE, fullWidth, isBasicLatinLetter, isSeparator, isTone,
  lastCodePoint, SPACE, toneConverted, removedSpacesTonesSeparators
} from './StringUtils';

export enum InputForm {
  Cantonese = 1,
  Transparent = 2,
  Options = 3,
}

export enum Highlight {
  Start = 0,
  Unchanged = 1,
  End = 2,
}

export enum PageTransformation {
  Establish = 0,
  PreviousPage = 1,
  NextPage = 2,
}

export interface SessionListener {
  commitText(text: string): void;
  deleteBackward(): void;
  sendEnter(): void;
  setPreview(text: string): void;
  clearPreview(): void;
  updateUI(): void;
  hideKeyboard(): void;
  openSettings(): void;
  switchInputMethod(): void;
  settingsChanged(): void;
  notify(message: string): void;
}

/**
 * Platform-independent input state machine.
 *
 * This mirrors the macOS input controller: a raw Jyutping buffer, an async
 * candidate query, paging and a candidate panel. Both the phone keyboard and
 * the desktop physical-keyboard path drive the same object.
 */
export class InputSession {
  private engine: TypeDuckEngine;
  readonly settings: Settings;
  private listener: SessionListener | undefined = undefined;

  private buffer: string = '';
  private candidates: Candidate[] = [];
  private firstIndex: number = 0;
  private lastIndex: number = 0;
  private highlightedIndex: number = 0;
  private optionsHighlightedIndex: number = 0;
  private selectedCandidates: Candidate[] = [];
  private inputForm: InputForm = InputForm.Cantonese;
  private suggestionSerial: number = 0;
  private lastSpaceTime: number = 0;
  private lastOutputChar: string = '';
  private lastSpacePrecedingChar: string = '';
  private cangjieMark: string = '';

  constructor(engine: TypeDuckEngine, settings: Settings) {
    this.engine = engine;
    this.settings = settings;
  }

  setListener(listener: SessionListener): void {
    this.listener = listener;
  }

  // -----------------------------------------------------------------
  // Queries used by the UI
  // -----------------------------------------------------------------

  getBuffer(): string {
    return this.buffer;
  }

  getSettings(): Settings {
    return this.settings;
  }

  requestOpenSettings(): void {
    if (this.listener !== undefined) {
      this.listener.openSettings();
    }
  }

  requestSwitchInputMethod(): void {
    if (this.listener !== undefined) {
      this.listener.switchInputMethod();
    }
  }

  requestHideKeyboard(): void {
    if (this.listener !== undefined) {
      this.listener.hideKeyboard();
    }
  }

  getInputForm(): InputForm {
    return this.inputForm;
  }

  getHighlightedIndex(): number {
    return this.highlightedIndex;
  }

  getOptionsHighlightedIndex(): number {
    return this.optionsHighlightedIndex;
  }

  isBuffering(): boolean {
    return this.buffer.length > 0;
  }

  getCandidates(): Candidate[] {
    return this.candidates;
  }

  getDisplayCandidates(): DisplayCandidate[] {
    if (this.candidates.length === 0) {
      return [];
    }
    const result: DisplayCandidate[] = [];
    const bound = Math.min(this.lastIndex + 1, this.candidates.length);
    for (let index = this.firstIndex; index < bound; index++) {
      result.push(new DisplayCandidate(this.candidates[index], index));
    }
    return result;
  }

  getPageSize(): number {
    return Math.max(1, this.settings.candidatePageSize);
  }

  getMark(): string {
    if (this.buffer.length === 0) {
      return '';
    }
    if (this.buffer.charAt(0) === '`') {
      return this.cangjieMark.length > 0 ? this.cangjieMark : this.buffer;
    }
    const processing = toneConverted(this.buffer);
    if (containsSeparatorOrTone(processing)) {
      return formattedForMark(processing);
    }
    const first = this.candidates.length > 0 ? this.candidates[0] : undefined;
    if (first !== undefined && characterCount(first.input) === characterCount(processing)) {
      return first.mark;
    }
    const segmentation = this.engine.segmentation(processing);
    const best = segmentation.first;
    if (best === undefined) {
      return formattedForMark(processing);
    }
    const leadingLength = schemeLength(best);
    let leading: string = '';
    for (let index = 0; index < best.length; index++) {
      if (index > 0) {
        leading += SPACE;
      }
      leading += best[index].text;
    }
    if (leadingLength === characterCount(processing)) {
      return leading;
    }
    const tail = dropFirstCodePoint(processing, leadingLength);
    return leading + SPACE + tail;
  }

  getOptions(): string[] {
    const zh = this.settings.interfaceLanguage === 'zh';
    return [
      zh ? '繁體' : 'Traditional',
      zh ? '简体' : 'Simplified',
      zh ? '半形' : 'Half Width',
      zh ? '全形' : 'Full Width',
      zh ? '粵語標點' : 'Cantonese Punctuation',
      zh ? '英文標點' : 'English Punctuation',
      zh ? '表情建議' : 'Emoji Suggestions',
      zh ? '關閉表情' : 'Disable Emoji',
    ];
  }

  getOptionChecked(index: number): boolean {
    switch (index) {
      case 0: return this.settings.characterStandard === CharacterStandard.Traditional;
      case 1: return this.settings.characterStandard === CharacterStandard.Simplified;
      case 2: return this.settings.characterForm === CharacterForm.HalfWidth;
      case 3: return this.settings.characterForm === CharacterForm.FullWidth;
      case 4: return this.settings.punctuationForm === PunctuationForm.Cantonese;
      case 5: return this.settings.punctuationForm === PunctuationForm.English;
      case 6: return this.settings.emojiSuggestions;
      case 7: return !this.settings.emojiSuggestions;
      default: return false;
    }
  }

  // -----------------------------------------------------------------
  // Text buffer operations
  // -----------------------------------------------------------------

  insertLetter(letter: string): void {
    if (this.inputForm === InputForm.Options) {
      return;
    }
    if (this.settings.inputMethodMode === InputMethodMode.ABC) {
      this.commitTextRaw(letter);
      return;
    }
    this.buffer += letter;
    this.lastSpaceTime = 0;
    this.refresh();
  }

  /** Insert a digit from the on-screen number/symbol page. */
  insertDigit(value: string): void {
    const text = this.settings.characterForm === CharacterForm.FullWidth
      ? fullWidth(value) : value;
    this.insertLiteral(text);
  }

  /** Insert a literal symbol/number chosen from a long-press menu. */
  insertLiteral(text: string): void {
    if (this.buffer.length > 0) {
      const raw = this.buffer;
      this.buffer = '';
      this.commitTextRaw(raw);
      this.clearCandidates();
    }
    this.commitTextRaw(text);
    if (this.listener !== undefined) {
      this.listener.clearPreview();
    }
    this.notifyUI();
  }

  insertSeparator(): void {
    if (this.inputForm === InputForm.Options) {
      return;
    }
    const first = this.candidates.length > 0 ? this.candidates[0] : undefined;
    if (first !== undefined && first.type !== CandidateType.Compose &&
      this.buffer.length > 0 && this.buffer.charAt(0) !== '`') {
      this.buffer += '\u0027';
      this.refresh();
      return;
    }
    this.commitPunctuation(PunctuationKey.quote, false);
  }

  pressSpace(fullWidthRequested: boolean = false): void {
    if (this.inputForm === InputForm.Options) {
      this.handleOptions();
      return;
    }
    if (this.inputForm === InputForm.Transparent) {
      this.commitTextRaw(SPACE);
      return;
    }
    if (this.candidates.length > 0) {
      this.lastSpaceTime = 0;
      this.commitCandidate(this.candidates[this.highlightedIndex]);
      return;
    }
    if (this.buffer.length > 0) {
      this.lastSpaceTime = 0;
      this.passBuffer();
      return;
    }
    const now = Date.now();
    // Matches TypeDuck-Android / Gboard: a double space only becomes a full
    // stop when the character before the first space is a letter or digit.
    // Repeated spaces after a space (or start of input) stay plain spaces.
    if (this.settings.doubleSpaceFullStop && now - this.lastSpaceTime < 350 &&
      isLetterOrDigitChar(this.lastSpacePrecedingChar)) {
      if (this.listener !== undefined) {
        this.listener.deleteBackward();
      }
      this.lastSpaceTime = 0;
      this.commitTextRaw('。');
      return;
    }
    this.lastSpaceTime = now;
    this.lastSpacePrecedingChar = this.lastOutputChar;
    const text = (fullWidthRequested || this.settings.characterForm === CharacterForm.FullWidth)
      ? FULL_WIDTH_SPACE : SPACE;
    this.commitTextRaw(text);
  }

  pressReturn(shift: boolean): void {
    this.lastSpaceTime = 0;
    if (this.inputForm === InputForm.Options) {
      this.handleOptions();
      return;
    }
    if (this.buffer.length > 0) {
      if (shift && this.candidates.length > 0) {
        const candidate = this.candidates[this.highlightedIndex];
        if (candidate.isCantonese()) {
          this.commitTextRaw(candidate.romanization);
          this.clearBuffer();
          return;
        }
      }
      this.passBuffer();
      return;
    }
    if (this.listener !== undefined) {
      this.lastOutputChar = '';
      this.listener.sendEnter();
    }
  }

  pressBackspace(control: boolean): void {
    this.lastSpaceTime = 0;
    if (this.inputForm === InputForm.Options) {
      this.handleOptions(-1);
      return;
    }
    if (this.buffer.length === 0) {
      if (this.listener !== undefined) {
        this.lastOutputChar = '';
        this.listener.deleteBackward();
      }
      return;
    }
    if (control && this.candidates.length > 0) {
      const candidate = this.candidates[this.highlightedIndex];
      if (candidate.isCantonese()) {
        this.engine.removeUserCandidate(candidate);
        this.refreshAfterDelete();
      }
      return;
    }
    const chars = characters(this.buffer);
    chars.pop();
    this.buffer = chars.join('');
    this.refresh();
  }

  pressEscape(): void {
    if (this.inputForm === InputForm.Options) {
      this.handleOptions(-1);
      return;
    }
    if (this.buffer.length > 0) {
      this.clearBuffer();
    }
  }

  pressArrowUp(): void {
    if (this.inputForm === InputForm.Options) {
      if (this.optionsHighlightedIndex > 0) {
        this.optionsHighlightedIndex--;
        this.notifyUI();
      }
      return;
    }
    if (this.candidates.length === 0) {
      return;
    }
    if (this.highlightedIndex === this.firstIndex) {
      this.updateDisplay(PageTransformation.PreviousPage, Highlight.End);
    } else {
      this.highlightedIndex = Math.max(this.firstIndex, this.highlightedIndex - 1);
      this.notifyUI();
    }
  }

  pressArrowDown(): void {
    if (this.inputForm === InputForm.Options) {
      if (this.optionsHighlightedIndex < this.getOptions().length - 1) {
        this.optionsHighlightedIndex++;
        this.notifyUI();
      }
      return;
    }
    if (this.candidates.length === 0) {
      return;
    }
    if (this.highlightedIndex === this.lastIndex) {
      this.updateDisplay(PageTransformation.NextPage, Highlight.Start);
    } else {
      this.highlightedIndex = Math.min(this.lastIndex, this.highlightedIndex + 1);
      this.notifyUI();
    }
  }

  pressArrowLeft(): void {
    if (this.inputForm === InputForm.Options) {
      return;
    }
    this.updateDisplay(PageTransformation.PreviousPage, Highlight.Unchanged);
  }

  pressArrowRight(): void {
    if (this.inputForm === InputForm.Options) {
      return;
    }
    this.updateDisplay(PageTransformation.NextPage, Highlight.Unchanged);
  }

  pressTab(shift: boolean): void {
    if (this.inputForm === InputForm.Options) {
      if (shift) {
        this.pressArrowUp();
      } else {
        this.pressArrowDown();
      }
      return;
    }
    if (shift) {
      this.pressArrowUp();
    } else {
      this.pressArrowDown();
    }
  }

  pressPage(up: boolean): void {
    if (this.inputForm === InputForm.Options) {
      return;
    }
    this.updateDisplay(
      up ? PageTransformation.PreviousPage : PageTransformation.NextPage,
      Highlight.Unchanged
    );
  }

  pressHome(): void {
    if (this.candidates.length > 0) {
      this.updateDisplay(PageTransformation.Establish, Highlight.Start);
    }
  }

  pressNumber(number: number, shift: boolean, controlShift: boolean): void {
    if (this.inputForm === InputForm.Options) {
      this.handleOptions(number === 0 ? 9 : number - 1);
      return;
    }
    if (controlShift) {
      if (number >= 0 && number <= 5) {
        this.handleOptions(number);
      }
      return;
    }
    if (shift) {
      const key = numberKeyOf(number);
      if (key !== undefined) {
        this.pressPunctuation(key, true);
      }
      return;
    }
    if (this.candidates.length > 0) {
      const index = number === 0 ? 9 : number - 1;
      const absolute = this.firstIndex + index;
      if (absolute >= this.firstIndex && absolute <= this.lastIndex) {
        this.commitCandidate(this.candidates[absolute]);
      }
      return;
    }
    const digit = number.toString();
    const text = this.settings.characterForm === CharacterForm.FullWidth
      ? fullWidth(digit) : digit;
    this.commitTextRaw(text);
  }

  pressPunctuation(key: PunctuationKey, shift: boolean): void {
    if (this.inputForm === InputForm.Options) {
      return;
    }
    if (this.buffer.length > 0 && !shift) {
      if (key.keyText === ',' || key.keyText === '-') {
        this.updateDisplay(PageTransformation.PreviousPage, Highlight.Unchanged);
        return;
      }
      if (key.keyText === '.' || key.keyText === '=') {
        this.updateDisplay(PageTransformation.NextPage, Highlight.Unchanged);
        return;
      }
      if (key.keyText === '[') {
        const candidate = this.candidates[this.highlightedIndex];
        if (candidate !== undefined) {
          this.commitTextRaw(firstCodePoint(candidate.text));
          this.aftercare(candidate, false);
        }
        return;
      }
      if (key.keyText === ']') {
        const candidate = this.candidates[this.highlightedIndex];
        if (candidate !== undefined) {
          this.commitTextRaw(lastCodePoint(candidate.text));
          this.aftercare(candidate, false);
        }
        return;
      }
    }
    if (this.settings.punctuationForm === PunctuationForm.Cantonese) {
      const symbol = shift ? key.instantShiftingSymbol : key.instantSymbol;
      if (symbol.length > 0) {
        const text = this.buffer + symbol;
        this.buffer = '';
        this.commitTextRaw(text);
        this.clearCandidates();
        return;
      }
      if (this.buffer.length > 0) {
        const text = this.buffer;
        this.buffer = '';
        this.commitTextRaw(text);
      }
      this.buffer = shift ? key.shiftingKeyText : key.keyText;
      this.refresh();
    } else {
      const symbol = shift ? key.shiftingKeyText : key.keyText;
      const text = this.buffer + symbol;
      this.buffer = '';
      this.commitTextRaw(text);
      this.clearCandidates();
    }
  }

  commitPunctuation(key: PunctuationKey, shift: boolean): void {
    this.pressPunctuation(key, shift);
  }

  // -----------------------------------------------------------------
  // Candidate selection
  // -----------------------------------------------------------------

  commitCandidate(candidate: Candidate | undefined): void {
    this.lastSpaceTime = 0;
    if (candidate === undefined) {
      return;
    }
    if (candidate.type === CandidateType.Compose) {
      this.commitTextRaw(candidate.text);
      this.clearBuffer();
      return;
    }
    this.commitTextRaw(candidate.text);
    this.aftercare(candidate, true);
  }

  selectCandidateAt(absoluteIndex: number): void {
    if (absoluteIndex < 0 || absoluteIndex >= this.candidates.length) {
      return;
    }
    this.commitCandidate(this.candidates[absoluteIndex]);
  }

  private aftercare(candidate: Candidate, shouldProcessUserLexicon: boolean): void {
    if (this.buffer.charAt(0) === '`') {
      this.selectedCandidates = [];
      const leadingCount = characterCount(candidate.input) + 2;
      if (characterCount(this.buffer) > leadingCount) {
        const head = Array.from(this.buffer).slice(0, 2).join('');
        const tail = dropFirstCodePoint(this.buffer, leadingCount);
        this.buffer = head + tail;
      } else {
        this.buffer = '';
      }
    } else if (this.buffer.length === 0 ||
      !isBasicLatinLetter(this.buffer.charAt(0))) {
      this.selectedCandidates = [];
      this.buffer = '';
    } else {
      if (shouldProcessUserLexicon && candidate.isCantonese()) {
        this.selectedCandidates.push(candidate);
      } else {
        this.selectedCandidates = [];
      }
      const inputCount = characterCount(candidate.input);
      const bufferPlain = removedSpacesTonesSeparators(this.buffer);
      const romanizationPlain = removedSpacesTonesSeparators(candidate.romanization);
      if (romanizationPlain.length > 0 && bufferPlain === romanizationPlain) {
        this.buffer = '';
      } else {
        let tail = dropFirstCodePoint(this.buffer, inputCount);
        while (tail.charAt(0) === '\u0027') {
          tail = dropFirstCodePoint(tail, 1);
        }
        this.buffer = tail;
      }
    }
    if (this.buffer.length === 0) {
      this.finishComposition();
    } else {
      this.refresh();
    }
  }

  private finishComposition(): void {
    if (this.selectedCandidates.length > 0) {
      let merged = this.selectedCandidates[0];
      for (let index = 1; index < this.selectedCandidates.length; index++) {
        const next = Candidate.merge(merged, this.selectedCandidates[index]);
        if (next !== undefined) {
          merged = next;
        }
      }
      this.engine.handleUserSelection(merged);
    }
    this.selectedCandidates = [];
    this.candidates = [];
    this.firstIndex = 0;
    this.lastIndex = 0;
    this.highlightedIndex = 0;
    if (this.listener !== undefined) {
      this.listener.clearPreview();
    }
    this.notifyUI();
  }

  private passBuffer(): void {
    if (this.buffer.length === 0) {
      return;
    }
    const text = this.settings.characterForm === CharacterForm.HalfWidth
      ? this.buffer : fullWidth(this.buffer);
    this.commitTextRaw(text);
    this.clearBuffer();
  }

  // -----------------------------------------------------------------
  // Suggestions
  // -----------------------------------------------------------------

  private async refresh(): Promise<void> {
    if (this.listener !== undefined) {
      this.listener.setPreview(this.getMark());
    }
    if (this.buffer.length === 0) {
      this.clearCandidates();
      this.notifyUI();
      return;
    }
    const first = this.buffer.charAt(0);
    if (!isBasicLatinLetter(first) && first !== '`') {
      if (characterCount(this.buffer) === 1) {
        this.candidates = PunctuationKey.punctuationCandidates(this.buffer);
        this.resetPage(Highlight.Start);
      } else {
        this.candidates = [];
        this.resetPage(Highlight.Start);
      }
      this.notifyUI();
      return;
    }
    if (first === '`') {
      await this.performReverseLookup();
      return;
    }
    await this.performSuggestion();
  }

  private async performSuggestion(): Promise<void> {
    const serial = ++this.suggestionSerial;
    const processing = toneConverted(this.buffer);
    const needsSymbols = this.settings.emojiSuggestions && this.selectedCandidates.length === 0;
    let suggestions: Candidate[] = [];
    try {
      suggestions = await this.engine.suggest(processing, needsSymbols);
    } catch (error) {
      if (this.listener !== undefined) {
        this.listener.notify('Suggestion query failed');
      }
    }
    if (serial !== this.suggestionSerial) {
      return;
    }
    this.candidates = suggestions;
    this.resetPage(Highlight.Start);
    if (this.listener !== undefined) {
      this.listener.setPreview(this.getMark());
    }
    this.notifyUI();
  }

  private async performReverseLookup(): Promise<void> {
    const serial = ++this.suggestionSerial;
    const count = characterCount(this.buffer);
    if (count < 2) {
      this.candidates = [];
      this.cangjieMark = this.buffer;
      this.resetPage(Highlight.Start);
      this.notifyUI();
      return;
    }
    const head = Array.from(this.buffer).slice(0, 2).join('');
    const tail = Array.from(this.buffer).slice(2).join('');
    const second = this.buffer.charAt(1);
    let suggestions: Candidate[] = [];
    let markText = this.buffer;
    try {
      if (second === 'p' || second === 'r') {
        const schemes = this.engine.pinyinSegmentation(tail);
        suggestions = await this.engine.pinyinReverseLookup(tail, schemes);
        const marked = this.markForPinyin(tail, schemes);
        markText = head + SPACE + marked;
      } else if (second === 'c' || second === 'v') {
        const converted = this.cangjieCharacters(tail);
        if (converted.length === characterCount(tail)) {
          markText = converted;
          suggestions = await this.engine.cangjieReverseLookup(
            tail, this.settings.cangjieVariant
          );
        } else {
          markText = this.buffer;
        }
      } else if (second === 's' || second === 'x' || second === 'b') {
        const transformed = strokeTransform(tail);
        const converted = strokeCharacters(transformed);
        if (converted.length === characterCount(tail)) {
          markText = converted;
          suggestions = await this.engine.strokeReverseLookup(transformed);
        } else {
          markText = this.buffer;
        }
      } else if (second === 'l' || second === 'q') {
        const structureText = toneConverted(tail);
        const segmentation = this.engine.segmentation(structureText);
        suggestions = await this.engine.structureReverseLookup(
          structureText, this.buffer, segmentation
        );
        markText = head + SPACE + this.markForSchemeText(structureText, segmentation);
      }
    } catch (error) {
      suggestions = [];
      markText = this.buffer;
      if (this.listener !== undefined) {
        this.listener.notify('Reverse lookup failed');
      }
    }
    if (serial !== this.suggestionSerial) {
      return;
    }
    this.cangjieMark = markText;
    this.candidates = suggestions;
    this.resetPage(Highlight.Start);
    if (this.listener !== undefined) {
      this.listener.setPreview(markText);
    }
    this.notifyUI();
  }

  private markForPinyin(text: string, schemes: string[][]): string {
    if (schemes.length === 0 || schemes[0].length === 0) {
      return text;
    }
    const best = schemes[0];
    let leading = '';
    let leadingLength = 0;
    for (let index = 0; index < best.length; index++) {
      if (index > 0) {
        leading += SPACE;
      }
      leading += best[index];
      leadingLength += characterCount(best[index]);
    }
    if (leadingLength === characterCount(text)) {
      return leading;
    }
    return leading + SPACE + dropFirstCodePoint(text, leadingLength);
  }

  private markForSchemeText(text: string, segmentation: SegmentationInfo): string {
    const best = segmentation.first;
    if (best === undefined) {
      return text;
    }
    const leadingLength = schemeLength(best);
    let leading = '';
    for (let index = 0; index < best.length; index++) {
      if (index > 0) {
        leading += SPACE;
      }
      leading += best[index].text;
    }
    if (leadingLength === characterCount(text)) {
      return leading;
    }
    return leading + SPACE + dropFirstCodePoint(text, leadingLength);
  }

  private cangjieCharacters(text: string): string {
    let result = '';
    for (let index = 0; index < text.length; index++) {
      const ch = text.charAt(index).toLowerCase();
      const converted = cangjieLetter(ch);
      if (converted.length === 0) {
        return '';
      }
      result += converted;
    }
    return result;
  }

  // -----------------------------------------------------------------
  // Paging / options
  // -----------------------------------------------------------------

  private resetPage(highlight: Highlight): void {
    const pageSize = this.getPageSize();
    this.firstIndex = 0;
    this.lastIndex = Math.min(pageSize - 1, this.candidates.length - 1);
    this.highlightedIndex = highlight === Highlight.End ? this.lastIndex : this.firstIndex;
  }

  updateDisplay(transformation: PageTransformation, highlight: Highlight): void {
    const count = this.candidates.length;
    if (count === 0) {
      this.firstIndex = 0;
      this.lastIndex = 0;
      this.highlightedIndex = 0;
      this.notifyUI();
      return;
    }
    const pageSize = this.getPageSize();
    let newFirst = this.firstIndex;
    if (transformation === PageTransformation.Establish) {
      newFirst = 0;
    } else if (transformation === PageTransformation.PreviousPage) {
      if (this.firstIndex === 0) {
        return;
      }
      newFirst = Math.max(0, this.firstIndex - pageSize);
    } else {
      if (this.lastIndex >= count - 1) {
        return;
      }
      newFirst = this.lastIndex + 1;
    }
    this.firstIndex = newFirst;
    this.lastIndex = Math.min(newFirst + pageSize - 1, count - 1);
    if (highlight === Highlight.Start) {
      this.highlightedIndex = this.firstIndex;
    } else if (highlight === Highlight.End) {
      this.highlightedIndex = this.lastIndex;
    } else {
      this.highlightedIndex = Math.min(this.highlightedIndex, this.lastIndex);
      this.highlightedIndex = Math.max(this.highlightedIndex, this.firstIndex);
    }
    this.notifyUI();
  }

  openOptions(): void {
    this.inputForm = InputForm.Options;
    this.optionsHighlightedIndex = 0;
    this.notifyUI();
  }

  closeOptions(): void {
    this.inputForm = InputForm.Cantonese;
    this.notifyUI();
  }

  toggleOptions(): void {
    if (this.inputForm === InputForm.Options) {
      this.closeOptions();
    } else {
      this.openOptions();
    }
  }

  handleOptions(index?: number): void {
    if (index === undefined) {
      index = this.optionsHighlightedIndex;
    }
    switch (index) {
      case 0:
        this.settings.characterStandard = CharacterStandard.Traditional;
        break;
      case 1:
        this.settings.characterStandard = CharacterStandard.Simplified;
        break;
      case 2:
        this.settings.characterForm = CharacterForm.HalfWidth;
        break;
      case 3:
        this.settings.characterForm = CharacterForm.FullWidth;
        break;
      case 4:
        this.settings.punctuationForm = PunctuationForm.Cantonese;
        break;
      case 5:
        this.settings.punctuationForm = PunctuationForm.English;
        break;
      case 6:
        this.settings.emojiSuggestions = true;
        break;
      case 7:
        this.settings.emojiSuggestions = false;
        break;
      default:
        break;
    }
    this.inputForm = InputForm.Cantonese;
    if (this.listener !== undefined) {
      this.listener.settingsChanged();
      this.listener.clearPreview();
    }
    this.refresh();
  }

  toggleCharacterStandard(): void {
    this.settings.characterStandard =
      this.settings.characterStandard === CharacterStandard.Traditional
        ? CharacterStandard.Simplified : CharacterStandard.Traditional;
    if (this.listener !== undefined) {
      this.listener.settingsChanged();
    }
    this.headerChanged();
  }

  togglePunctuationForm(): void {
    this.settings.punctuationForm =
      this.settings.punctuationForm === PunctuationForm.Cantonese
        ? PunctuationForm.English : PunctuationForm.Cantonese;
    if (this.listener !== undefined) {
      this.listener.settingsChanged();
    }
    this.headerChanged();
  }

  toggleInputMode(): void {
    this.settings.inputMethodMode =
      this.settings.inputMethodMode === InputMethodMode.Cantonese
        ? InputMethodMode.ABC : InputMethodMode.Cantonese;
    if (this.listener !== undefined) {
      this.listener.settingsChanged();
    }
    this.clearBuffer();
    this.headerChanged();
  }

  private headerChanged(): void {
    this.refresh();
    this.notifyUI();
  }

  private refreshAfterDelete(): void {
    this.refresh();
  }

  // -----------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------

  clearBuffer(): void {
    this.buffer = '';
    this.candidates = [];
    this.selectedCandidates = [];
    this.firstIndex = 0;
    this.lastIndex = 0;
    this.highlightedIndex = 0;
    this.cangjieMark = '';
    this.suggestionSerial++;
    if (this.listener !== undefined) {
      this.listener.clearPreview();
    }
    this.notifyUI();
  }

  private clearCandidates(): void {
    this.candidates = [];
    this.firstIndex = 0;
    this.lastIndex = 0;
    this.highlightedIndex = 0;
  }

  private commitTextRaw(text: string): void {
    if (text.length > 0) {
      this.lastOutputChar = lastCodePoint(text);
    }
    if (this.listener !== undefined) {
      this.listener.commitText(text);
    }
  }

  private notifyUI(): void {
    if (this.listener !== undefined) {
      this.listener.updateUI();
    }
  }
}

function containsSeparatorOrTone(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const ch = text.charAt(index);
    if (isTone(ch) || isSeparator(ch)) {
      return true;
    }
  }
  return false;
}

// Mirrors TypeDuck-Android's isLetterOrDigit check for double-space full stop.
function isLetterOrDigitChar(text: string): boolean {
  if (text.length === 0) {
    return false;
  }
  if (text.toLowerCase() !== text.toUpperCase()) {
    return true;
  }
  const code = text.codePointAt(0) ?? 0;
  if (code >= 0x30 && code <= 0x39) {
    return true;
  }
  if (code >= 0x0660 && code <= 0x0669) {
    return true;
  }
  if (code >= 0x06F0 && code <= 0x06F9) {
    return true;
  }
  if (code >= 0x4E00 && code <= 0x9FFF) {
    return true;
  }
  if (code >= 0x3400 && code <= 0x4DBF) {
    return true;
  }
  if (code >= 0xF900 && code <= 0xFAFF) {
    return true;
  }
  if (code >= 0x3040 && code <= 0x30FF) {
    return true;
  }
  if (code >= 0xAC00 && code <= 0xD7AF) {
    return true;
  }
  if (code >= 0xFF10 && code <= 0xFF19) {
    return true;
  }
  return false;
}

function numberKeyOf(number: number): PunctuationKey | undefined {
  switch (number) {
    case 0: return PunctuationKey.number0Zero;
    case 1: return PunctuationKey.number1One;
    case 2: return PunctuationKey.number2Two;
    case 3: return PunctuationKey.number3Three;
    case 4: return PunctuationKey.number4Four;
    case 5: return PunctuationKey.number5Five;
    case 6: return PunctuationKey.number6Six;
    case 7: return PunctuationKey.number7Seven;
    case 8: return PunctuationKey.number8Eight;
    case 9: return PunctuationKey.number9Nine;
    default: return undefined;
  }
}

function cangjieLetter(letter: string): string {
  switch (letter) {
    case 'a': return '日';
    case 'b': return '月';
    case 'c': return '金';
    case 'd': return '木';
    case 'e': return '水';
    case 'f': return '火';
    case 'g': return '土';
    case 'h': return '竹';
    case 'i': return '戈';
    case 'j': return '十';
    case 'k': return '大';
    case 'l': return '中';
    case 'm': return '一';
    case 'n': return '弓';
    case 'o': return '人';
    case 'p': return '心';
    case 'q': return '手';
    case 'r': return '口';
    case 's': return '尸';
    case 't': return '廿';
    case 'u': return '山';
    case 'v': return '女';
    case 'w': return '田';
    case 'x': return '難';
    case 'y': return '卜';
    case 'z': return '重';
    default: return '';
  }
}

function strokeTransform(text: string): string {
  let result = '';
  for (let index = 0; index < text.length; index++) {
    const ch = text.charAt(index).toLowerCase();
    if (ch === 'h' || ch === 't' || ch === 'j' || ch === '1') {
      result += 'w';
    } else if (ch === 'k' || ch === '2') {
      result += 's';
    } else if (ch === 'p' || ch === 'l' || ch === '3') {
      result += 'a';
    } else if (ch === 'n' || ch === 'u' || ch === '4') {
      result += 'd';
    } else if (ch === 'i' || ch === '5' || ch === 'z') {
      result += 'z';
    } else {
      result += ch;
    }
  }
  return result;
}

function strokeCharacters(text: string): string {
  let result = '';
  for (let index = 0; index < text.length; index++) {
    switch (text.charAt(index)) {
      case 'w': result += '⼀'; break;
      case 's': result += '⼁'; break;
      case 'a': result += '⼃'; break;
      case 'd': result += '⼂'; break;
      case 'z': result += '⼄'; break;
      default: return '';
    }
  }
  return result;
}
