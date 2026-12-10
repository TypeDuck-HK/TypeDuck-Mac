/**
 * TypeDuck HarmonyOS 移植 — 由 Keenran Lee 移植到 ArkTS / ArkUI。
 * PC / 2in1 floating candidate panel. Ported by Keenran Lee.
 */
import { InputForm, InputSession } from '../core/InputSession';
import { CandidateType, Comment, DisplayCandidate, isAnnotationLanguage } from '../core/Model';
import { Settings } from '../core/Settings';

@Entry
@Component
struct CandidatePanel {
  @StorageLink('typeduckRevision') revision: number = 0;
  @StorageLink('typeduckReady') ready: boolean = false;
  @StorageLink('typeduckInputForm') inputForm: number = 1;

  private getSession(): InputSession | undefined {
    return AppStorage.get<InputSession>('typeduckSession');
  }

  private getSettings(): Settings | undefined {
    return AppStorage.get<Settings>('typeduckSettings');
  }

  private displayCandidates(): DisplayCandidate[] {
    const session = this.getSession();
    if (session === undefined) {
      return [];
    }
    return session.getDisplayCandidates();
  }

  private visibleComments(item: DisplayCandidate): Comment[] {
    const settings = this.getSettings();
    if (settings === undefined) {
      return item.comments.slice(0, 2);
    }
    const result: Comment[] = [];
    for (const comment of item.comments) {
      if (!isAnnotationLanguage(comment.language) &&
        !settings.enabledCommentLanguages.includes(comment.language)) {
        continue;
      }
      if (comment.language === settings.primaryCommentLanguage) {
        result.unshift(comment);
      } else {
        result.push(comment);
      }
    }
    return result.slice(0, 2);
  }

  private isHighlighted(index: number): boolean {
    const session = this.getSession();
    return session !== undefined && session.getHighlightedIndex() === index;
  }

  private commitCandidate(candidate: DisplayCandidate): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.commitCandidate(candidate.candidate);
    }
  }

  // Fixed slots below are rebuilt whenever `revision` changes. Reading
  // `revision` inside these helpers is what keeps the IME panel reactive;
  // a ForEach over displayCandidates() did not re-render in the panel window.
  private slotItem(slot: number): DisplayCandidate | undefined {
    const revision = this.revision;
    const list = this.displayCandidates();
    return revision >= 0 && slot >= 0 && slot < list.length ? list[slot] : undefined;
  }

  private slotText(slot: number): string {
    const item = this.slotItem(slot);
    return item === undefined ? '' : item.candidate.text;
  }

  private slotRomanization(slot: number): string {
    const item = this.slotItem(slot);
    return item === undefined ? '' : item.candidate.romanization;
  }

  private slotType(slot: number): CandidateType {
    const item = this.slotItem(slot);
    return item === undefined ? CandidateType.Compose : item.candidate.type;
  }

  private slotHighlighted(slot: number): boolean {
    const item = this.slotItem(slot);
    return item !== undefined && this.isHighlighted(item.candidateIndex);
  }

  private slotStarred(slot: number): boolean {
    const item = this.slotItem(slot);
    return item !== undefined && item.candidate.order < 0;
  }

  private slotComments(slot: number): Comment[] {
    const item = this.slotItem(slot);
    return item === undefined ? [] : this.visibleComments(item);
  }

  private slotCommentText(slot: number, commentIndex: number): string {
    const comments = this.slotComments(slot);
    return commentIndex < comments.length ? comments[commentIndex].text : '';
  }

  private slotCount(): number {
    const revision = this.revision;
    return revision >= 0 ? this.displayCandidates().length : 0;
  }

  private totalCandidates(): number {
    const session = this.getSession();
    return this.revision >= 0 && session !== undefined ? session.getCandidates().length : 0;
  }

  private commitSlot(slot: number): void {
    const item = this.slotItem(slot);
    if (item !== undefined) {
      this.commitCandidate(item);
    }
  }

  private options(): string[] {
    const session = this.getSession();
    return session === undefined ? [] : session.getOptions();
  }

  private optionText(slot: number): string {
    const revision = this.revision;
    const list = this.options();
    return revision >= 0 && slot >= 0 && slot < list.length ? list[slot] : '';
  }

  private optionHighlighted(index: number): boolean {
    const session = this.getSession();
    return session !== undefined && session.getOptionsHighlightedIndex() === index;
  }

  private optionChecked(index: number): boolean {
    const session = this.getSession();
    return session !== undefined && session.getOptionChecked(index);
  }

  private selectOption(index: number): void {
    const session = this.getSession();
    if (session !== undefined) {
      session.handleOptions(index);
    }
  }

  private pageable(): boolean {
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

  @Builder
  CandidateSlot(slot: number) {
    if (this.slotItem(slot) !== undefined) {
      Row({ space: 8 }) {
        Text(((slot % 10) + 1).toString())
          .fontSize(12)
          .fontColor(this.slotHighlighted(slot) ? '#EAF3FF' : '#7B8490')
          .width(16)
          .textAlign(TextAlign.Center)
        Column({ space: 1 }) {
          if (this.slotType(slot) === CandidateType.Cantonese &&
            this.slotRomanization(slot).length > 0) {
            Text(this.slotRomanization(slot))
              .fontSize(11)
              .fontColor(this.slotHighlighted(slot) ? '#EAF3FF' : '#8A8F98')
              .maxLines(1)
          }
          Row({ space: 6 }) {
            Text(this.slotText(slot))
              .fontSize(this.getSettings()?.candidateFontSize ?? 21)
              .fontColor(this.slotHighlighted(slot) ? '#FFFFFF' : '#1A1E24')
              .maxLines(1)
            if (this.slotCommentText(slot, 0).length > 0) {
              Text(this.slotCommentText(slot, 0))
                .fontSize(11)
                .fontColor(this.slotHighlighted(slot) ? '#EAF3FF' : '#7B8490')
                .maxLines(1)
            }
            if (this.slotCommentText(slot, 1).length > 0) {
              Text(this.slotCommentText(slot, 1))
                .fontSize(11)
                .fontColor(this.slotHighlighted(slot) ? '#EAF3FF' : '#7B8490')
                .maxLines(1)
            }
          }
        }
        .alignItems(HorizontalAlign.Start)
        .layoutWeight(1)
        Text('★')
          .fontSize(10)
          .fontColor(this.slotHighlighted(slot) ? '#EAF3FF' : '#0A84FF')
          .visibility(this.slotStarred(slot) ? Visibility.Visible : Visibility.None)
      }
      .width('100%')
      .height(46)
      .padding({ left: 8, right: 8 })
      .borderRadius(7)
      .backgroundColor(this.slotHighlighted(slot) ? '#0A84FF' : '#00000000')
      .onClick(() => {
        this.commitSlot(slot);
      })
      .id('pc-cand-' + slot.toString() + '-' + this.revision.toString())
    }
  }

  @Builder
  OptionSlot(slot: number) {
    if (this.optionText(slot).length > 0) {
      Row({ space: 8 }) {
        Text(((slot % 10) + 1).toString())
          .fontSize(12)
          .fontColor(this.optionHighlighted(slot) ? '#EAF3FF' : '#7B8490')
          .width(16)
          .textAlign(TextAlign.Center)
        Text(this.optionText(slot))
          .fontSize(17)
          .fontColor(this.optionHighlighted(slot) ? '#FFFFFF' : '#1A1E24')
          .layoutWeight(1)
        Text('✓')
          .fontSize(16)
          .fontColor(this.optionHighlighted(slot) ? '#FFFFFF' : '#0A84FF')
          .visibility(this.optionChecked(slot) ? Visibility.Visible : Visibility.None)
      }
      .width('100%')
      .height(48)
      .padding({ left: 8, right: 8 })
      .borderRadius(7)
      .backgroundColor(this.optionHighlighted(slot) ? '#0A84FF' : '#00000000')
      .onClick(() => {
        this.selectOption(slot);
      })
      .id('pc-opt-' + slot.toString() + '-' + this.revision.toString())
    }
  }

  @Builder
  CandidateList() {
    Column({ space: 2 }) {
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
      Row() {
        Blank()
        Text(this.totalCandidates().toString() + ' 個候選')
          .fontSize(10)
          .fontColor('#A0A6AE')
        Blank()
      }
      .width('100%')
      .height(20)
      .visibility(this.slotCount() > 0 ? Visibility.Visible : Visibility.None)
      .id('count-' + this.revision.toString())
    }
    .width('100%')
  }

  @Builder
  OptionsList() {
    Column({ space: 2 }) {
      this.OptionSlot(0)
      this.OptionSlot(1)
      this.OptionSlot(2)
      this.OptionSlot(3)
      this.OptionSlot(4)
      this.OptionSlot(5)
      this.OptionSlot(6)
      this.OptionSlot(7)
    }
    .width('100%')
  }

  build() {
    Column() {
      Row({ space: 6 }) {
        Text(this.getSession()?.getMark() ?? '')
          .fontSize(12)
          .fontColor('#0A84FF')
          .padding({ left: 8, right: 8 })
          .height(24)
          .borderRadius(5)
          .backgroundColor('#E8F1FF')
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .visibility((this.getSession()?.getMark() ?? '').length > 0 ?
            Visibility.Visible : Visibility.None)
        Blank()
        Text('‹')
          .fontSize(16)
          .fontColor('#6B7280')
          .width(22)
          .textAlign(TextAlign.Center)
          .onClick(() => {
            this.flipPage(true);
          })
          .visibility(this.pageable() ? Visibility.Visible : Visibility.None)
        Text('›')
          .fontSize(16)
          .fontColor('#6B7280')
          .width(22)
          .textAlign(TextAlign.Center)
          .onClick(() => {
            this.flipPage(false);
          })
          .visibility(this.pageable() ? Visibility.Visible : Visibility.None)
      }
      .width('100%')
      .height(32)
      .padding({ left: 8, right: 6 })
      .id('header-' + this.revision.toString())

      if (this.inputForm === InputForm.Options) {
        this.OptionsList()
      } else {
        this.CandidateList()
      }
    }
    .width('100%')
    .padding({ left: 4, right: 4, top: 2, bottom: 4 })
    .backgroundColor('#F7FFFFFF')
    .borderRadius(10)
    .border({ width: 1, color: '#22000000' })
    .shadow({ radius: 16, color: '#33000000', offsetY: 4 })
  }
}
