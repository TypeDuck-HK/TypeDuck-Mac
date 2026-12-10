/**
 * TypeDuck HarmonyOS 移植 — 由 Keenran Lee 移植到 ArkTS / ArkUI。
 * Phone soft keyboard. Ported to HarmonyOS by Keenran Lee.
 */
import { InputSession } from '../core/InputSession';
import {
  Candidate, CandidateType, CharacterStandard, DisplayCandidate, InputMethodMode,
  isAnnotationLanguage, PunctuationForm
} from '../core/Model';
import { Settings } from '../core/Settings';
import { PunctuationKey } from '../core/Punctuation';
import {
  KeyboardPage, KeySpec, lettersPage, numbersPage, pageFromName,
  symbolsPage1, symbolsPage2
} from '../keyboard/KeyboardKeys';
import { vibrator } from '@kit.SensorServiceKit';

@Entry
@Component
struct Keyboard {
  @StorageLink('typeduckRevision') revision: number = 0;
  @StorageLink('typeduckReady') ready: boolean = false;
  @State shifted: boolean = false;
  @State page: KeyboardPage = KeyboardPage.Letters;
  @State previewLabel: string = '';

  private getSession(): InputSession | undefined {
    return AppStorage.get<InputSession>('typeduckSession');
  }

  private getSettings(): Settings | undefined {
    const session = this.getSession();
    if (session !== undefined) {
      return session.settings;
    }
    return AppStorage.get<Settings>('typeduckSettings');
  }

  private rows(): KeySpec[][] {
    switch (this.page) {
      case KeyboardPage.Numbers:
        return numbersPage();
      case KeyboardPage.Symbols1:
        return symbolsPage1();
      case KeyboardPage.Symbols2:
        return symbolsPage2();
      default:
        return lettersPage(this.shifted);
    }
  }

  private haptic(): void {
    const settings = this.getSettings();
    if (settings === undefined || !settings.hapticFeedback) {
      return;
    }
    try {
      vibrator.startVibration(
        { type: 'time', duration: 10 },
        { id: 0, usage: 'touch' }
      ).catch(() => {
      });
    } catch (error) {
    }
  }

  private handleKey(key: KeySpec): void {
    const session = this.getSession();
    if (session === undefined) {
      return;
    }
    this.haptic();
    switch (key.kind) {
      case 'letter':
        session.insertLetter(key.value);
        if (this.shifted) {
          this.shifted = false;
        }
        break;
      case 'digit':
        session.insertDigit(key.value);
        break;
      case 'symbol':
        session.insertLiteral(key.value);
        break;
      case 'punct':
        if (key.value === 'comma') {
          session.pressPunctuation(PunctuationKey.comma, this.shifted);
        } else {
          session.pressPunctuation(PunctuationKey.period, this.shifted);
        }
        break;
      case 'space':
        session.pressSpace();
        break;
      case 'enter':
        session.pressReturn(this.shifted);
        break;
      case 'backspace':
        session.pressBackspace(false);
        break;
      case 'shift':
        this.shifted = !this.shifted;
        break;
      case 'page':
        this.page = pageFromName(key.value);
        this.shifted = false;
        break;
      case 'globe':
        session.requestSwitchInputMethod();
        break;
      case 'settings':
        session.requestOpenSettings();
        break;
      case 'hide':
        session.requestHideKeyboard();
        break;
      default:
        break;
    }
  }

  private handleLongPress(key: KeySpec): void {
    const session = this.getSession();
    const settings = this.getSettings();
    if (session === undefined || key.longPress.length === 0) {
      return;
    }
    if (settings !== undefined && !settings.symbolsOnQWERTY) {
      return;
    }
    this.haptic();
    if (/^[0-9]+$/.test(key.longPress)) {
      session.insertDigit(key.longPress);
    } else {
      session.insertLiteral(key.longPress);
    }
  }

  private keyBackground(key: KeySpec): string {
    if (key.kind === 'shift' && this.shifted) {
      return '#DEAA3B';
    }
    if (key.accent) {
      return '#DEAA3B';
    }
    if (key.functional) {
      return '#AEB3BB';
    }
    return '#FFFFFF';
  }

  private keyColor(key: KeySpec): string {
    if (key.kind === 'shift' && this.shifted) {
      return '#FFFFFF';
    }
    if (key.accent) {
      return '#FFFFFF';
    }
    if (key.functional) {
      return '#1A1E24';
    }
    return '#1A1E24';
  }

  private isHighlighted(index: number): boolean {
    const session = this.getSession();
    return session !== undefined && session.getHighlightedIndex() === index;
  }

  private displayCandidates(): DisplayCandidate[] {
    const session = this.getSession();
    if (session === undefined) {
      return [];
    }
    return session.getDisplayCandidates();
  }

  private markText(): string {
    const session = this.getSession();
    return session === undefined ? '' : session.getMark();
  }

  private commentFontSize(): number {
    const candidateSize = this.getSettings()?.candidateFontSize ?? 18;
    return Math.max(9, Math.round(candidateSize / 1.8));
  }

  private commentText(item: DisplayCandidate): string {
    const settings = this.getSettings();
    if (settings === undefined) {
      return item.comments.length > 0 ? item.comments[0].text : '';
    }
    let fallback = '';
    for (const comment of item.comments) {
      if (!isAnnotationLanguage(comment.language) &&
        !settings.enabledCommentLanguages.includes(comment.language)) {
        continue;
      }
      if (comment.language === settings.primaryCommentLanguage) {
        return comment.text;
      }
      if (fallback.length === 0) {
        fallback = comment.text;
      }
    }
    return fallback;
  }

  private isTraditional(): boolean {
    return this.revision >= 0 &&
      this.getSettings()?.characterStandard === CharacterStandard.Traditional;
  }

  private isCantoneseMode(): boolean {
    return this.revision >= 0 &&
      this.getSettings()?.inputMethodMode === InputMethodMode.Cantonese;
  }

  private isCantonesePunctuation(): boolean {
    return this.revision >= 0 &&
      this.getSettings()?.punctuationForm === PunctuationForm.Cantonese;
  }

  private canPage(): boolean {
    const session = this.getSession();
    if (session === undefined) {
      return false;
    }
    return session.getCandidates().length > session.getPageSize();
  }

  private flipPage(up: boolean): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.pressPage(up);
    }
  }

  private commitCandidate(candidate: Candidate): void {
    const session = this.getSession();
    if (session !== undefined) {
      this.haptic();
      session.commitCandidate(candidate);
    }
  }

  private toggleStandard(): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.toggleCharacterStandard();
    }
  }

  private toggleMode(): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.toggleInputMode();
    }
  }

  private togglePunctuation(): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.togglePunctuationForm();
    }
  }

  private switchInputMethod(): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.requestSwitchInputMethod();
    }
  }

  private openSettings(): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.requestOpenSettings();
    }
  }

  private hideKeyboard(): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.requestHideKeyboard();
    }
  }

  private togglePage(): void {
    this.page = this.page === KeyboardPage.Letters
      ? KeyboardPage.Numbers : KeyboardPage.Letters;
    this.shifted = false;
  }

  @Builder
  KeyView(key: KeySpec) {
    Column() {
      Text(key.label)
        .fontSize(key.kind === 'space' ? 15 : (key.functional ? 16 : 22))
        .fontWeight(key.kind === 'space' ? FontWeight.Medium : FontWeight.Regular)
        .fontColor(this.keyColor(key))
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .layoutWeight(key.width)
    .height(43)
    .margin({ left: 2.5, right: 2.5, top: 2.5, bottom: 2.5 })
    .justifyContent(FlexAlign.Center)
    .borderRadius(8)
    .backgroundColor(this.keyBackground(key))
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.previewLabel = key.kind === 'space' ? '空格' : key.label;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.previewLabel = '';
      }
    })
    .gesture(
      GestureGroup(GestureMode.Exclusive,
        LongPressGesture({ repeat: false, duration: 380 })
          .onAction(() => {
            this.handleLongPress(key);
            this.previewLabel = '';
          }),
        TapGesture()
          .onAction(() => {
            this.handleKey(key);
            this.previewLabel = '';
          })
      )
    )
  }

  private slotItem(index: number): DisplayCandidate | undefined {
    const revision = this.revision;
    const list = this.displayCandidates();
    return revision >= 0 && index >= 0 && index < list.length ? list[index] : undefined;
  }

  private slotCandidate(index: number): Candidate | undefined {
    const item = this.slotItem(index);
    return item === undefined ? undefined : item.candidate;
  }

  private slotText(index: number): string {
    const item = this.slotItem(index);
    return item === undefined ? '' : item.candidate.text;
  }

  private slotRomanization(index: number): string {
    const item = this.slotItem(index);
    return item === undefined ? '' : item.candidate.romanization;
  }

  private slotCandidateType(index: number): CandidateType {
    const item = this.slotItem(index);
    return item === undefined ? CandidateType.Cantonese : item.candidate.type;
  }

  private slotCommentsLength(index: number): number {
    const item = this.slotItem(index);
    return item === undefined ? 0 : item.comments.length;
  }

  private slotCommentText(index: number): string {
    const item = this.slotItem(index);
    return item === undefined ? '' : this.commentText(item);
  }

  private slotHighlighted(index: number): boolean {
    const item = this.slotItem(index);
    return item !== undefined && this.isHighlighted(item.candidateIndex);
  }

  @Builder
  CandidateSlot(index: number) {
    if (this.revision >= 0 && index < this.displayCandidates().length) {
      this.CandidateItem(index)
    }
  }

  @Builder
  CandidateItem(index: number) {
    Row({ space: 5 }) {
      Text(((index % 10) + 1).toString())
        .fontSize(10)
        .fontColor(this.slotHighlighted(index) ? '#FFFFFF' : '#8A8F98')
        .width(10)
        .textAlign(TextAlign.Center)
      Column({ space: 1 }) {
        if (this.slotCandidateType(index) === CandidateType.Cantonese &&
          this.slotRomanization(index).length > 0) {
          Text(this.slotRomanization(index))
            .fontSize(this.commentFontSize())
            .fontColor(this.slotHighlighted(index) ? '#F7E9C8' : '#8A8F98')
            .visibility(this.getSettings()?.showRomanization === true ?
              Visibility.Visible : Visibility.None)
            .maxLines(1)
        }
        Row({ space: 4 }) {
          Text(this.slotText(index))
            .fontSize(this.getSettings()?.candidateFontSize ?? 20)
            .fontColor(this.slotHighlighted(index) ? '#FFFFFF' : '#1A1E24')
            .maxLines(1)
          if (this.slotCommentsLength(index) > 0) {
            Text(this.slotCommentText(index))
              .fontSize(this.commentFontSize())
              .fontColor(this.slotHighlighted(index) ? '#F7E9C8' : '#7B8490')
              .visibility(this.slotCommentText(index).length > 0 ?
                Visibility.Visible : Visibility.None)
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
              .constraintSize({ maxWidth: 120 })
          }
        }
        .alignItems(VerticalAlign.Bottom)
      }
      .alignItems(HorizontalAlign.Start)
    }
    .height(42)
    .padding({ left: 7, right: 7 })
    .borderRadius(7)
    .backgroundColor(this.slotHighlighted(index) ? '#DEAA3B' : '#FFFFFF')
    .onClick(() => {
      const candidate = this.slotCandidate(index);
      if (candidate !== undefined) {
        this.commitCandidate(candidate);
      }
    })
    .id('cand-' + index.toString() + '-' + this.revision.toString())
  }

  @Builder
  CandidateBar() {
    Row() {
      Scroll() {
        Row({ space: 4 }) {
          Text(this.markText())
            .fontSize(14)
            .fontColor('#B88524')
            .padding({ left: 6, right: 6 })
            .height(34)
            .borderRadius(6)
            .backgroundColor('#FBF3DF')
            .visibility(this.markText().length > 0 ? Visibility.Visible : Visibility.None)
            .maxLines(1)
            .id('mark-' + this.revision.toString())
          this.CandidateSlot(0)
          this.CandidateSlot(1)
          this.CandidateSlot(2)
          this.CandidateSlot(3)
          this.CandidateSlot(4)
          this.CandidateSlot(5)
          this.CandidateSlot(6)
          this.CandidateSlot(7)
          this.CandidateSlot(8)
          this.CandidateSlot(9)
          Row({ space: 8 }) {
            Image($r('app.media.app_icon')).width(22).height(22).borderRadius(5)
            Text('TypeDuck 打得粵拼輸入法')
              .fontSize(13)
              .fontColor('#5F6670')
          }
          .height(38)
          .visibility(this.displayCandidates().length === 0 && this.markText().length === 0 ?
            Visibility.Visible : Visibility.None)
          .id('brand-' + this.revision.toString())
        }
        .padding({ left: 6, right: 6 })
      }
      .scrollable(ScrollDirection.Horizontal)
      .scrollBar(BarState.Off)
      .layoutWeight(1)
      .height(46)

      Text(this.previewLabel)
        .fontSize(16)
        .fontColor('#1A1E24')
        .padding({ left: 10, right: 10 })
        .height(34)
        .borderRadius(8)
        .backgroundColor('#FFFFFF')
        .shadow({ radius: 8, color: '#22000000', offsetY: 2 })
        .visibility(this.previewLabel.length > 0 && this.getSettings()?.keyPreview === true ?
          Visibility.Visible : Visibility.None)

      Column() {
        Text('‹').fontSize(18).fontColor('#5F6670').height(20)
          .onClick(() => {
            this.flipPage(true);
          })
        Text('›').fontSize(18).fontColor('#5F6670').height(20)
          .onClick(() => {
            this.flipPage(false);
          })
      }
      .width(22)
      .height(44)
      .justifyContent(FlexAlign.Center)
      .visibility(this.canPage() ? Visibility.Visible : Visibility.None)
      .id('pager-' + this.revision.toString())
    }
    .width('100%')
    .height(48)
    .backgroundColor('#EDEFF2')
    .zIndex(2)
    .id('candidate-bar-' + this.revision.toString())
  }

  @Builder
  Toolbar() {
    Row({ space: 6 }) {
      Image($r('app.media.app_icon')).width(20).height(20).borderRadius(4)
      Text('TypeDuck')
        .fontSize(12)
        .fontWeight(FontWeight.Medium)
        .fontColor('#3C424A')
      Text(this.isTraditional() ? '繁' : '简')
          .fontSize(12)
          .fontColor(this.isTraditional() ? '#7A5310' : '#3C424A')
          .padding({ left: 7, right: 7 })
          .height(24)
          .borderRadius(12)
          .backgroundColor(this.isTraditional() ? '#F4DCA9' : '#FFFFFF')
          .onClick(() => {
            this.toggleStandard();
          })
        Text(this.isCantoneseMode() ? '粵' : 'EN')
          .fontSize(12)
          .fontColor(this.isCantoneseMode() ? '#7A5310' : '#3C424A')
          .padding({ left: 7, right: 7 })
          .height(24)
          .borderRadius(12)
          .backgroundColor(this.isCantoneseMode() ? '#F4DCA9' : '#FFFFFF')
          .onClick(() => {
            this.toggleMode();
          })
        Text(this.isCantonesePunctuation() ? '，。' : ',.')
          .fontSize(11)
          .fontColor(this.isCantonesePunctuation() ? '#7A5310' : '#3C424A')
          .padding({ left: 6, right: 6 })
          .height(24)
          .borderRadius(12)
          .backgroundColor(this.isCantonesePunctuation() ? '#F4DCA9' : '#FFFFFF')
          .onClick(() => {
            this.togglePunctuation();
          })
      Blank()
      Text(this.page === KeyboardPage.Letters ? '123' : 'ABC')
        .fontSize(11)
        .fontColor('#3C424A')
        .height(24)
        .padding({ left: 7, right: 7 })
        .borderRadius(12)
        .backgroundColor('#FFFFFF')
        .onClick(() => {
          this.togglePage();
        })
      Text('🌐')
        .fontSize(14)
        .height(24)
        .width(28)
        .textAlign(TextAlign.Center)
        .onClick(() => {
          this.switchInputMethod();
        })
      Text('⚙')
        .fontSize(14)
        .height(24)
        .width(28)
        .textAlign(TextAlign.Center)
        .onClick(() => {
          this.openSettings();
        })
      Text('⌄')
        .fontSize(16)
        .height(24)
        .width(26)
        .textAlign(TextAlign.Center)
        .onClick(() => {
          this.hideKeyboard();
        })
    }
    .width('100%')
    .height(32)
    .padding({ left: 8, right: 6 })
    .backgroundColor('#EDEFF2')
    .zIndex(3)
    .id('toolbar-' + this.revision.toString())
  }

  @Builder
  KeyRows() {
    Column({ space: 0 }) {
      if (this.page >= KeyboardPage.Letters &&
        (this.shifted === true || this.shifted === false)) {
        ForEach(this.rows(), (row: KeySpec[], rowIndex: number) => {
          Row() {
            ForEach(row, (key: KeySpec, keyIndex: number) => {
              this.KeyView(key)
            }, (key: KeySpec) => key.kind + key.value + key.label)
          }
          .width('100%')
          .padding({ left: 2, right: 2 })
        }, (row: KeySpec[], rowIndex: number) =>
          this.page.toString() + '_' + this.shifted.toString() + '_' + rowIndex.toString())
      }
    }
    .width('100%')
    .padding({ left: 3, right: 3, top: 2, bottom: 2 })
    .id('keys-' + this.page.toString() + '-' + this.shifted.toString())
  }

  build() {
    Column() {
      if (this.revision >= 0) {
        this.CandidateBar()
      }
      this.Toolbar()
      this.KeyRows()
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#D6D9DE')
    .clip(true)
  }
}
