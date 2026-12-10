import { common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { BusinessError } from '@kit.BasicServicesKit';
import { TypeDuckService } from '../common/TypeDuckService';
import { CangjieVariant, Language, languageName } from '../core/Model';
import { Settings } from '../core/Settings';

const SETTINGS_STORE: string = 'typeduck_settings';

@Entry
@Component
struct Index {
  @State ready: boolean = false;
  @State errorMessage: string = '';
  @State selectedSection: number = 0;
  @State version: number = 0;
  @State screenWidth: number = 0;
  @State showOnboarding: boolean = false;
  @State onboardingStep: number = 0;
  @State testText: string = '';
  private service: TypeDuckService | undefined = undefined;
  private settings: Settings = new Settings();
  private context: common.UIAbilityContext | undefined = undefined;

  aboutToAppear(): void {
    this.context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    this.load();
  }

  private async load(): Promise<void> {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    try {
      this.service = await TypeDuckService.get(context);
      this.settings = this.service.settings;
      this.ready = true;
    } catch (error) {
      const err = error as BusinessError;
      this.errorMessage = err.message;
      return;
    }
    try {
      const store = await preferences.getPreferences(context, SETTINGS_STORE);
      const onboarded = await store.get('onboarded', false);
      this.showOnboarding = onboarded !== true;
    } catch (error) {
      // Preference access failure must not block the settings UI.
    }
  }

  private zh(): boolean {
    return this.settings.interfaceLanguage !== 'en';
  }

  private t(chinese: string, english: string): string {
    return this.zh() ? chinese : english;
  }

  private persist(): void {
    this.version++;
    if (this.service !== undefined) {
      this.service.saveSettings();
    }
  }

  private async finishOnboarding(): Promise<void> {
    this.showOnboarding = false;
    const context = this.context;
    if (context === undefined) {
      return;
    }
    try {
      const store = await preferences.getPreferences(context, SETTINGS_STORE);
      await store.put('onboarded', true);
      await store.flush();
    } catch (error) {
    }
  }

  private openInputMethodSettings(): void {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    context.startAbility({
      bundleName: 'com.huawei.hmos.settings',
      abilityName: 'com.huawei.hmos.settings.MainAbility',
      uri: 'set_input'
    }).catch((error: BusinessError) => {
      this.errorMessage = error.message;
    });
  }

  private openUrl(url: string): void {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    context.startAbility({
      action: 'ohos.want.action.viewData',
      entities: ['entity.system.browsable'],
      uri: url
    }).catch((error: BusinessError) => {
      this.errorMessage = error.message;
    });
  }

  private boolValue(key: string): boolean {
    switch (key) {
      case 'emoji': return this.settings.emojiSuggestions;
      case 'romanization': return this.settings.showRomanization;
      case 'reverse': return this.settings.showReverseLookup;
      case 'memory': return this.settings.inputMemoryOn;
      case 'haptic': return this.settings.hapticFeedback;
      case 'sound': return this.settings.soundFeedback;
      case 'preview': return this.settings.keyPreview;
      case 'autoCap': return this.settings.autoCapitalization;
      case 'doubleSpace': return this.settings.doubleSpaceFullStop;
      case 'symbols': return this.settings.symbolsOnQWERTY;
      default: return false;
    }
  }

  private setBool(key: string, value: boolean): void {
    switch (key) {
      case 'emoji': this.settings.emojiSuggestions = value; break;
      case 'romanization': this.settings.showRomanization = value; break;
      case 'reverse': this.settings.showReverseLookup = value; break;
      case 'memory': this.settings.inputMemoryOn = value; break;
      case 'haptic': this.settings.hapticFeedback = value; break;
      case 'sound': this.settings.soundFeedback = value; break;
      case 'preview': this.settings.keyPreview = value; break;
      case 'autoCap': this.settings.autoCapitalization = value; break;
      case 'doubleSpace': this.settings.doubleSpaceFullStop = value; break;
      case 'symbols': this.settings.symbolsOnQWERTY = value; break;
      default: break;
    }
    this.persist();
  }

  private clearMemory(): void {
    if (this.service === undefined) {
      return;
    }
    AlertDialog.show({
      title: this.t('清除輸入記憶', 'Clear input memory'),
      message: this.t('所有學習過的詞組都會被刪除，此操作不可復原。',
        'All learned phrases will be deleted. This cannot be undone.'),
      primaryButton: {
        value: this.t('取消', 'Cancel'),
        action: () => {
        }
      },
      secondaryButton: {
        value: this.t('清除', 'Clear'),
        fontColor: '#C0392B',
        action: () => {
          this.service?.engine.clearUserLexicon();
        }
      }
    });
  }

  private toggleLanguage(language: Language): void {
    const enabled = this.settings.isCommentLanguageEnabled(language);
    if (enabled && this.settings.enabledCommentLanguages.length <= 1) {
      return;
    }
    this.settings.toggleCommentLanguage(language, !enabled);
    if (!this.settings.isCommentLanguageEnabled(this.settings.primaryCommentLanguage)) {
      for (const candidate of this.settings.enabledCommentLanguages) {
        this.settings.primaryCommentLanguage = candidate;
        break;
      }
    }
    this.persist();
  }

  @Builder
  SectionTitle(title: string, subtitle: string) {
    Column({ space: 3 }) {
      Text(title).fontSize(20).fontWeight(FontWeight.Bold).fontColor('#1A1E24')
      Text(subtitle).fontSize(12).fontColor('#7B8490')
    }
    .width('100%')
    .alignItems(HorizontalAlign.Start)
  }

  @Builder
  ToggleRow(title: string, subtitle: string, key: string) {
    Row({ space: 12 }) {
      Column({ space: 2 }) {
        Text(title).fontSize(15).fontColor('#1A1E24')
        if (subtitle.length > 0) {
          Text(subtitle).fontSize(11).fontColor('#8A8F98')
        }
      }
      .alignItems(HorizontalAlign.Start)
      .layoutWeight(1)
      Toggle({ type: ToggleType.Switch, isOn: this.boolValue(key) })
        .selectedColor('#DEAA3B')
        .onChange((isOn: boolean) => {
          this.setBool(key, isOn);
        })
    }
    .width('100%')
    .padding({ top: 10, bottom: 10 })
  }

  @Builder
  LanguageChip(language: Language) {
    Text(languageName(language))
      .fontSize(13)
      .fontColor(this.settings.isCommentLanguageEnabled(language) ? '#FFFFFF' : '#3C424A')
      .padding({ left: 13, right: 13, top: 7, bottom: 7 })
      .borderRadius(16)
      .backgroundColor(this.settings.isCommentLanguageEnabled(language) ? '#DEAA3B' : '#FFFFFF')
      .border({ width: 1, color: this.settings.isCommentLanguageEnabled(language) ? '#DEAA3B' : '#E1E4E8' })
      .margin({ right: 8, bottom: 8 })
      .onClick(() => {
        this.toggleLanguage(language);
      })
  }

  @Builder
  PrimaryLanguageChip(language: Language) {
    Text(languageName(language))
      .fontSize(13)
      .fontColor(this.settings.primaryCommentLanguage === language ? '#FFFFFF' :
        (this.settings.isCommentLanguageEnabled(language) ? '#3C424A' : '#B4B8BE'))
      .padding({ left: 13, right: 13, top: 7, bottom: 7 })
      .borderRadius(16)
      .backgroundColor(this.settings.primaryCommentLanguage === language ? '#DEAA3B' : '#FFFFFF')
      .border({ width: 1, color: this.settings.primaryCommentLanguage === language ? '#DEAA3B' : '#E1E4E8' })
      .margin({ right: 8, bottom: 8 })
      .onClick(() => {
        if (this.settings.isCommentLanguageEnabled(language)) {
          this.settings.primaryCommentLanguage = language;
          this.persist();
        }
      })
  }

  @Builder
  CangjieChip(variant: CangjieVariant) {
    Text(SettingsLanguages.cangjieName(variant))
      .fontSize(13)
      .fontColor(this.settings.cangjieVariant === variant ? '#FFFFFF' : '#3C424A')
      .padding({ left: 13, right: 13, top: 7, bottom: 7 })
      .borderRadius(16)
      .backgroundColor(this.settings.cangjieVariant === variant ? '#DEAA3B' : '#FFFFFF')
      .border({ width: 1, color: this.settings.cangjieVariant === variant ? '#DEAA3B' : '#E1E4E8' })
      .margin({ right: 8, bottom: 8 })
      .onClick(() => {
        this.settings.cangjieVariant = variant;
        this.persist();
      })
  }

  @Builder
  InterfaceChip(label: string, chinese: boolean) {
    Text(label)
      .fontSize(13)
      .fontColor(this.zh() === chinese ? '#FFFFFF' : '#3C424A')
      .padding({ left: 13, right: 13, top: 7, bottom: 7 })
      .borderRadius(16)
      .backgroundColor(this.zh() === chinese ? '#DEAA3B' : '#FFFFFF')
      .border({ width: 1, color: this.zh() === chinese ? '#DEAA3B' : '#E1E4E8' })
      .margin({ right: 8, bottom: 8 })
      .onClick(() => {
        this.settings.interfaceLanguage = chinese ? 'zh' : 'en';
        this.persist();
      })
  }

  @Builder
  SettingsContent() {
    Scroll() {
      Column({ space: 14 }) {
        this.SectionTitle(
          this.t('輸入設定', 'Input settings'),
          this.t('調整候選詞、提示語言與鍵盤行為', 'Tune candidates, prompts and keyboard behaviour')
        )

        Column({ space: 4 }) {
          Text(this.t('候選詞每頁數量', 'Candidates per page'))
            .fontSize(15).fontColor('#1A1E24')
          Row({ space: 12 }) {
            Button('−')
              .fontSize(18)
              .width(38).height(34)
              .backgroundColor('#F0F1F3')
              .fontColor('#1A1E24')
              .enabled(this.settings.candidatePageSize > 1)
              .onClick(() => {
                if (this.settings.candidatePageSize > 1) {
                  this.settings.candidatePageSize--;
                  this.persist();
                }
              })
            Text(this.settings.candidatePageSize.toString())
              .fontSize(20)
              .fontWeight(FontWeight.Medium)
              .fontColor('#1A1E24')
              .width(36)
              .textAlign(TextAlign.Center)
            Button('+')
              .fontSize(18)
              .width(38).height(34)
              .backgroundColor('#F0F1F3')
              .fontColor('#1A1E24')
              .enabled(this.settings.candidatePageSize < 10)
              .onClick(() => {
                if (this.settings.candidatePageSize < 10) {
                  this.settings.candidatePageSize++;
                  this.persist();
                }
              })
            Blank()
            Text(this.t('1–10', '1–10')).fontSize(11).fontColor('#9AA0A8')
          }
          .width('100%')
          .padding({ top: 10, bottom: 6 })

          Text(this.t('候選字大小', 'Candidate font size'))
            .fontSize(15).fontColor('#1A1E24')
          Row({ space: 12 }) {
            Button('−')
              .fontSize(18)
              .width(38).height(34)
              .backgroundColor('#F0F1F3')
              .fontColor('#1A1E24')
              .enabled(this.settings.candidateFontSize > 14)
              .onClick(() => {
                if (this.settings.candidateFontSize > 14) {
                  this.settings.candidateFontSize--;
                  this.persist();
                }
              })
            Text(this.settings.candidateFontSize.toString())
              .fontSize(20)
              .fontWeight(FontWeight.Medium)
              .fontColor('#1A1E24')
              .width(36)
              .textAlign(TextAlign.Center)
            Button('+')
              .fontSize(18)
              .width(38).height(34)
              .backgroundColor('#F0F1F3')
              .fontColor('#1A1E24')
              .enabled(this.settings.candidateFontSize < 28)
              .onClick(() => {
                if (this.settings.candidateFontSize < 28) {
                  this.settings.candidateFontSize++;
                  this.persist();
                }
              })
            Blank()
            Text(this.t('14–28', '14–28')).fontSize(11).fontColor('#9AA0A8')
          }
          .width('100%')
          .padding({ top: 6, bottom: 6 })
        }
        .width('100%')

        Divider().color('#EEF0F2')
        this.ToggleRow(this.t('顯示粵拼', 'Show Jyutping'),
          this.t('在候選詞上方顯示粵拼讀音', 'Show romanization above candidates'), 'romanization')
        this.ToggleRow(this.t('表情符號建議', 'Emoji suggestions'),
          this.t('輸入時同時顯示相關 Emoji', 'Show related emoji while typing'), 'emoji')
        this.ToggleRow(this.t('顯示反查碼', 'Show reverse lookup code'),
          this.t('在候選詞上方顯示反查編碼', 'Show reverse lookup code above candidates'), 'reverse')

        Divider().color('#EEF0F2')
        Text(this.t('提示語言', 'Prompt languages'))
          .fontSize(15).fontColor('#1A1E24')
        Text(this.t('候選詞旁會顯示所選語言的翻譯提示', 'Translations appear next to candidates'))
          .fontSize(11).fontColor('#8A8F98')
        Flex({ wrap: FlexWrap.Wrap }) {
          ForEach(SettingsLanguages.all(), (language: Language) => {
            this.LanguageChip(language)
          }, (language: Language) => this.version.toString() + language.toString())
        }
        .width('100%')

        Text(this.t('主要提示語言', 'Primary prompt language'))
          .fontSize(15).fontColor('#1A1E24')
        Flex({ wrap: FlexWrap.Wrap }) {
          ForEach(SettingsLanguages.all(), (language: Language) => {
            this.PrimaryLanguageChip(language)
          }, (language: Language) => this.version.toString() + 'primary-' + language.toString())
        }
        .width('100%')

        Divider().color('#EEF0F2')
        Text(this.t('反查字型', 'Reverse lookup variant'))
          .fontSize(15).fontColor('#1A1E24')
        Flex({ wrap: FlexWrap.Wrap }) {
          ForEach(SettingsLanguages.cangjieVariants(), (variant: CangjieVariant) => {
            this.CangjieChip(variant)
          }, (variant: CangjieVariant) => this.version.toString() + variant.toString())
        }
        .width('100%')

        Divider().color('#EEF0F2')
        this.ToggleRow(this.t('輸入記憶', 'Input memory'),
          this.t('記住常用詞組並優先顯示', 'Remember frequently used phrases'), 'memory')
        Button(this.t('清除輸入記憶', 'Clear input memory'))
          .fontSize(13)
          .fontColor('#C0392B')
          .backgroundColor('#FCEFED')
          .height(34)
          .onClick(() => {
            this.clearMemory();
          })

        Divider().color('#EEF0F2')
        this.ToggleRow(this.t('按鍵震動', 'Haptic feedback'),
          this.t('按下按鍵時震動', 'Vibrate on key press'), 'haptic')
        this.ToggleRow(this.t('按鍵聲音', 'Key sound'),
          this.t('按下按鍵時播放聲音（預留）', 'Play a sound on key press (reserved)'), 'sound')
        this.ToggleRow(this.t('按鍵預覽', 'Key preview'),
          this.t('按下按鍵時顯示放大提示', 'Show a magnified key preview'), 'preview')
        this.ToggleRow(this.t('自動大寫', 'Auto-capitalization'),
          this.t('英文模式下自動大寫句首', 'Capitalize the first letter of a sentence'), 'autoCap')
        this.ToggleRow(this.t('連按空白鍵輸入句號', 'Double-space full stop'),
          this.t('快速連按兩下空白鍵輸入「。」', 'Double tap space to insert a full stop'), 'doubleSpace')
        this.ToggleRow(this.t('字母鍵長按符號', 'Symbols on letter keys'),
          this.t('長按字母鍵輸入數字或標點', 'Long press letter keys for numbers and symbols'), 'symbols')

        Divider().color('#EEF0F2')
        Text(this.t('介面語言', 'Interface language'))
          .fontSize(15).fontColor('#1A1E24')
        Row({ space: 10 }) {
          this.InterfaceChip('中文', true)
          this.InterfaceChip('English', false)
        }
        .width('100%')
      }
      .width('100%')
      .padding({ left: 18, right: 18, top: 12, bottom: 40 })
    }
    .height('100%')
    .layoutWeight(1)
  }

  @Builder
  TestContent() {
    Scroll() {
      Column({ space: 14 }) {
        this.SectionTitle(
          this.t('鍵盤測試', 'Keyboard test'),
          this.t('在下方輸入框試打，記得先切換到 TypeDuck 鍵盤', 'Try the keyboard below. Select TypeDuck as your current keyboard first.')
        )
        TextArea({ placeholder: this.t('在這裡試打粵拼…', 'Try Jyutping here…') })
          .fontSize(18)
          .height(150)
          .backgroundColor('#FFFFFF')
          .borderRadius(12)
          .padding(14)
          .onChange((value: string) => {
            this.testText = value;
          })
        Text(this.t('提示：長按字母鍵可輸入數字或標點；輸入 si 按 1 可選「是」；輸入 siv 只顯示第一聲候選字。',
          'Tip: long-press a letter for numbers/symbols; type si then 1; siv filters tone 1 candidates.'))
          .fontSize(12)
          .fontColor('#7B8490')
          .lineHeight(19)
        Row({ space: 10 }) {
          Button(this.t('開啟系統輸入法設定', 'Open system keyboard settings'))
            .fontSize(13)
            .backgroundColor('#DEAA3B')
            .fontColor('#FFFFFF')
            .height(38)
            .onClick(() => {
              this.openInputMethodSettings();
            })
          Button(this.t('前往 TypeDuck 官網', 'TypeDuck website'))
            .fontSize(13)
            .backgroundColor('#F0E4C9')
            .fontColor('#7A5310')
            .height(38)
            .onClick(() => {
              this.openUrl('https://www.typeduck.hk');
            })
        }
        .width('100%')
      }
      .width('100%')
      .padding({ left: 18, right: 18, top: 12, bottom: 40 })
    }
    .height('100%')
    .layoutWeight(1)
  }

  @Builder
  HelpContent() {
    Scroll() {
      Column({ space: 14 }) {
        this.SectionTitle(this.t('使用說明', 'Help'),
          this.t('粵拼輸入、聲調、反查與快捷鍵', 'Jyutping, tones, reverse lookup and shortcuts'))
        Column({ space: 10 }) {
          Text(this.t('基本輸入', 'Basic typing')).fontSize(16).fontWeight(FontWeight.Medium)
          Text(this.t('以詞語為單位輸入，毋須逐字選字。例：neihou → 你好。輸入不完整音節也可使用縮寫，例：dlpou → 特朗普。',
            'Type whole words. Example: neihou → 你好. Abbreviations are supported: dlpou → 特朗普.'))
            .fontSize(13).fontColor('#5F6670').lineHeight(21)
          Text(this.t('聲調', 'Tones')).fontSize(16).fontWeight(FontWeight.Medium)
          Text(this.t('以 v/x/q/vv/xx/qq 代表 1/2/3/4/5/6 聲。例：si、siv、six、siq。',
            'Use v/x/q/vv/xx/qq for tones 1–6. Example: si, siv, six, siq.'))
            .fontSize(13).fontColor('#5F6670').lineHeight(21)
          Text(this.t('反查', 'Reverse lookup')).fontSize(16).fontWeight(FontWeight.Medium)
          Text(this.t('按 ` 再按 p/r（粵拼反查）、c/v（倉頡/速成）、s/x/b（筆畫）、l/q（拆字）。例：`lmukdaan → 查。',
            'Press ` then p/r (pinyin), c/v (Cangjie/Quick), s/x/b (stroke), l/q (structure). Example: `lmukdaan → 查.'))
            .fontSize(13).fontColor('#5F6670').lineHeight(21)
          Text(this.t('選項', 'Options')).fontSize(16).fontWeight(FontWeight.Medium)
          Text(this.t('按 Ctrl+Shift+` 或 F4 開啟選項：繁體/简体、半形/全形、粵語/英文標點。',
            'Press Ctrl+Shift+` or F4 for options: Traditional/Simplified, half/full width, Cantonese/English punctuation.'))
            .fontSize(13).fontColor('#5F6670').lineHeight(21)
          Text(this.t('快捷鍵', 'Shortcuts')).fontSize(16).fontWeight(FontWeight.Medium)
          Text(this.t('數字 1–0 選字；空白選第一個；方向鍵、Tab、PageUp/PageDown 翻頁；Esc 取消；Shift+Enter 輸出粵拼；Ctrl+Shift+Backspace 刪除學習詞。',
            '1–0 select; Space commits the first; arrows/Tab/PageUp/PageDown page; Esc cancels; Shift+Enter outputs Jyutping; Ctrl+Shift+Backspace removes a learned word.'))
            .fontSize(13).fontColor('#5F6670').lineHeight(21)
        }
        .width('100%')
        .padding(16)
        .backgroundColor('#FFFFFF')
        .borderRadius(14)
      }
      .width('100%')
      .padding({ left: 18, right: 18, top: 12, bottom: 40 })
    }
    .height('100%')
    .layoutWeight(1)
  }

  @Builder
  AboutContent() {
    Scroll() {
      Column({ space: 14 }) {
        this.SectionTitle(this.t('關於 TypeDuck', 'About TypeDuck'),
          this.t('為香港人與粵語學習者而設的粵拼輸入法', 'A Cantonese Jyutping input method for Hong Kong and learners'))
        Column({ space: 12 }) {
          Row({ space: 14 }) {
            Image($r('app.media.app_icon')).width(64).height(64).borderRadius(14)
            Column({ space: 4 }) {
              Text('TypeDuck').fontSize(22).fontWeight(FontWeight.Bold)
              Text(this.t('打得粵拼輸入法', 'Cantonese Jyutping IME')).fontSize(13).fontColor('#7B8490')
              Text(this.t('HarmonyOS 版 2.0.0', 'HarmonyOS edition 2.0.0')).fontSize(11).fontColor('#9AA0A8')
            }
            .alignItems(HorizontalAlign.Start)
          }
          Text(this.t('本輸入法由香港教育大學語言學及現代語言學系開發，原專案以 GPL-3.0 及 CC-BY-4.0 等開源授權發佈。HarmonyOS 版為社群移植，保留原專案之資料與商標 attribution。',
            'Originally developed by the Department of Linguistics and Modern Language Studies, The Education University of Hong Kong. The HarmonyOS port preserves upstream data and attribution under GPL-3.0 / CC-BY-4.0.'))
            .fontSize(12).fontColor('#5F6670').lineHeight(20)
          Button(this.t('TypeDuck 官網', 'TypeDuck website'))
            .fontSize(13).height(36).backgroundColor('#F0E4C9').fontColor('#7A5310')
            .onClick(() => {
              this.openUrl('https://www.typeduck.hk');
            })
          Button(this.t('GitHub 原始專案', 'GitHub upstream'))
            .fontSize(13).height(36).backgroundColor('#F0F1F3').fontColor('#3C424A')
            .onClick(() => {
              this.openUrl('https://github.com/TypeDuck-HK');
            })
          Text(this.t('資料來源：TypeDuck CoreIME、TypeDuck-Android、TypeDuck schema。詳見專案 docs/NOTICE.md。',
            'Data: TypeDuck CoreIME, TypeDuck-Android and the TypeDuck schema repository. See docs/NOTICE.md.'))
            .fontSize(10).fontColor('#9AA0A8').lineHeight(16)
        }
        .width('100%')
        .padding(16)
        .backgroundColor('#FFFFFF')
        .borderRadius(14)
      }
      .width('100%')
      .padding({ left: 18, right: 18, top: 12, bottom: 40 })
    }
    .height('100%')
    .layoutWeight(1)
  }

  @Builder
  SideBar() {
    Column({ space: 4 }) {
      Text(this.t('設定', 'Settings'))
        .fontSize(12).fontColor('#9AA0A8').padding({ left: 14, top: 12, bottom: 6 })
      this.NavItem(0, '⚙', this.t('一般設定', 'General'))
      this.NavItem(1, '⌨', this.t('鍵盤測試', 'Keyboard test'))
      this.NavItem(2, '?', this.t('使用說明', 'Help'))
      this.NavItem(3, 'ⓘ', this.t('關於', 'About'))
      Blank()
      Text('TypeDuck 2.0').fontSize(10).fontColor('#B4B8BE').padding(14)
    }
    .width(190)
    .height('100%')
    .padding({ top: 10 })
    .backgroundColor('#F0EDE6')
  }

  @Builder
  NavItem(index: number, icon: string, label: string) {
    Row({ space: 9 }) {
      Text(icon)
        .fontSize(15)
        .width(20)
        .textAlign(TextAlign.Center)
        .fontColor(this.selectedSection === index ? '#1A1E24' : '#5F6670')
      Text(label)
        .fontSize(14)
        .fontColor(this.selectedSection === index ? '#1A1E24' : '#5F6670')
      Blank()
    }
    .width('100%')
    .height(40)
    .padding({ left: 14, right: 12 })
    .borderRadius(8)
    .backgroundColor(this.selectedSection === index ? '#FFFFFF' : '#00000000')
    .onClick(() => {
      this.selectedSection = index;
    })
  }

  @Builder
  PhoneTabs() {
    Row({ space: 4 }) {
      this.PhoneTab(0, this.t('設定', 'Settings'))
      this.PhoneTab(1, this.t('測試', 'Test'))
      this.PhoneTab(2, this.t('說明', 'Help'))
      this.PhoneTab(3, this.t('關於', 'About'))
    }
    .width('100%')
    .height(42)
    .padding({ left: 10, right: 10, top: 5, bottom: 5 })
    .backgroundColor('#F6F1E7')
    .zIndex(3)
  }

  @Builder
  PhoneTab(index: number, label: string) {
    Text(label)
      .fontSize(13)
      .fontColor(this.selectedSection === index ? '#FFFFFF' : '#5F6670')
      .textAlign(TextAlign.Center)
      .layoutWeight(1)
      .height(32)
      .borderRadius(16)
      .backgroundColor(this.selectedSection === index ? '#DEAA3B' : '#FFFFFF')
      .onClick(() => {
        this.selectedSection = index;
      })
  }

  @Builder
  Header() {
    Row({ space: 12 }) {
      Image($r('app.media.app_icon')).width(46).height(46).borderRadius(11)
      Column({ space: 3 }) {
        Text('TypeDuck 打得粵拼輸入法').fontSize(20).fontWeight(FontWeight.Bold).fontColor('#1A1E24')
        Text(this.t('為香港人與粵語學習者而設的粵拼輸入法', 'Cantonese Jyutping for everyone at your fingertips'))
          .fontSize(11).fontColor('#7B8490')
      }
      .alignItems(HorizontalAlign.Start)
      .layoutWeight(1)
      Text(this.ready ? this.t('引擎已就緒', 'Engine ready') : this.t('載入中…', 'Loading…'))
        .fontSize(10)
        .fontColor(this.ready ? '#2E7D32' : '#9AA0A8')
        .padding({ left: 9, right: 9, top: 5, bottom: 5 })
        .borderRadius(11)
        .backgroundColor(this.ready ? '#E8F5E9' : '#F0F1F3')
    }
    .width('100%')
    .padding({ left: 18, right: 18, top: 14, bottom: 10 })
    .backgroundColor('#F6F1E7')
  }

  @Builder
  Onboarding() {
    Column() {
      Column({ space: 14 }) {
        Row() {
          Image($r('app.media.app_icon')).width(60).height(60).borderRadius(14)
          Blank()
          Text(this.onboardingStep.toString() + ' / 3').fontSize(11).fontColor('#9AA0A8')
        }
        .width('100%')
        if (this.onboardingStep === 0) {
          Text(this.t('歡迎使用 TypeDuck', 'Welcome to TypeDuck')).fontSize(24).fontWeight(FontWeight.Bold)
          Text(this.t('設有少數族裔語言提示的粵拼輸入法。有字想打？一裝即用，即刻打得。',
            'A Cantonese Jyutping keyboard with minority-language prompts. Type right away.'))
            .fontSize(14).fontColor('#5F6670').lineHeight(22)
        } else if (this.onboardingStep === 1) {
          Text(this.t('啟用 TypeDuck', 'Enable TypeDuck')).fontSize(24).fontWeight(FontWeight.Bold)
          Text(this.t('在系統設定的「語言和輸入法」中啟用 TypeDuck，並允許完全存取權限。',
            'Enable TypeDuck in Settings → Language & input, and allow full access.'))
            .fontSize(14).fontColor('#5F6670').lineHeight(22)
          Button(this.t('前往系統設定', 'Open system settings'))
            .fontSize(14).height(40).backgroundColor('#DEAA3B')
            .onClick(() => {
              this.openInputMethodSettings();
            })
        } else if (this.onboardingStep === 2) {
          Text(this.t('切換鍵盤', 'Select the keyboard')).fontSize(24).fontWeight(FontWeight.Bold)
          Text(this.t('在輸入框點擊鍵盤圖示，選擇 TypeDuck。手機可長按地球鍵切換；電腦可在輸入法選單中選擇。',
            'Tap the keyboard icon in any text field and choose TypeDuck. On phones, long-press the globe key; on PC use the input source menu.'))
            .fontSize(14).fontColor('#5F6670').lineHeight(22)
        } else {
          Text(this.t('完成', 'You’re done')).fontSize(24).fontWeight(FontWeight.Bold)
          Text(this.t('TypeDuck 已可使用。祝你打字愉快！', 'TypeDuck is ready. Happy typing!'))
            .fontSize(14).fontColor('#5F6670').lineHeight(22)
        }
        Blank()
        Row({ space: 10 }) {
          Button(this.t('跳過', 'Skip'))
            .fontSize(13).height(40).backgroundColor('#F0F1F3').fontColor('#5F6670')
            .onClick(() => {
              this.finishOnboarding();
            })
          Blank()
          if (this.onboardingStep < 3) {
            Button(this.t('下一步', 'Next'))
              .fontSize(14).height(40).backgroundColor('#DEAA3B')
              .onClick(() => {
                this.onboardingStep++;
              })
          } else {
            Button(this.t('開始使用', 'Start'))
              .fontSize(14).height(40).backgroundColor('#DEAA3B')
              .onClick(() => {
                this.finishOnboarding();
              })
          }
        }
        .width('100%')
      }
      .width('86%')
      .constraintSize({ maxWidth: 460 })
      .padding(24)
      .backgroundColor('#FFFFFF')
      .borderRadius(20)
      .shadow({ radius: 30, color: '#33000000', offsetY: 10 })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .backgroundColor('#99000000')
  }

  build() {
    Stack() {
      Column() {
        Text(this.version.toString()).fontSize(0.1).height(0).opacity(0)
        this.Header()
        if (this.errorMessage.length > 0) {
          Text(this.errorMessage).fontSize(12).fontColor('#C0392B').padding(10)
        }
        if (this.screenWidth >= 760) {
          Row() {
            this.SideBar()
            Column() {
              if (this.selectedSection === 0) {
                this.SettingsContent()
              } else if (this.selectedSection === 1) {
                this.TestContent()
              } else if (this.selectedSection === 2) {
                this.HelpContent()
              } else {
                this.AboutContent()
              }
            }
            .layoutWeight(1)
            .height('100%')
          }
          .layoutWeight(1)
          .width('100%')
        } else {
          this.PhoneTabs()
          Column() {
            if (this.selectedSection === 0) {
              this.SettingsContent()
            } else if (this.selectedSection === 1) {
              this.TestContent()
            } else if (this.selectedSection === 2) {
              this.HelpContent()
            } else {
              this.AboutContent()
            }
          }
          .layoutWeight(1)
          .width('100%')
          .clip(true)
        }
      }
      .width('100%')
      .height('100%')
      .backgroundColor('#F6F1E7')
      .onAreaChange((oldValue: Area, newValue: Area) => {
        this.screenWidth = parseFloat(newValue.width.toString());
      })

      if (this.showOnboarding && this.ready) {
        this.Onboarding()
      }
    }
    .width('100%')
    .height('100%')
    .id('typeduck-index-' + this.version.toString())
  }
}

class SettingsLanguages {
  static all(): Language[] {
    return [Language.English, Language.Hindi, Language.Indonesian, Language.Nepali, Language.Urdu];
  }

  static cangjieVariants(): CangjieVariant[] {
    return [
      CangjieVariant.Cangjie5, CangjieVariant.Cangjie3,
      CangjieVariant.Quick5, CangjieVariant.Quick3
    ];
  }

  static cangjieName(variant: CangjieVariant): string {
    switch (variant) {
      case CangjieVariant.Cangjie5: return '倉頡五代';
      case CangjieVariant.Cangjie3: return '倉頡三代';
      case CangjieVariant.Quick5: return '速成五代';
      default: return '速成三代';
    }
  }
}
