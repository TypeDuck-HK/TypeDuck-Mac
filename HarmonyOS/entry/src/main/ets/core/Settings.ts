import {
  CangjieVariant, CharacterForm, CharacterStandard, InputMethodMode, Language,
  PunctuationForm
} from './Model';

/** In-memory settings model. The ArkTS layer loads/saves this via Preferences. */
export class Settings {
  characterStandard: CharacterStandard = CharacterStandard.Traditional;
  characterForm: CharacterForm = CharacterForm.HalfWidth;
  punctuationForm: PunctuationForm = PunctuationForm.Cantonese;
  inputMethodMode: InputMethodMode = InputMethodMode.Cantonese;
  emojiSuggestions: boolean = false;
  candidatePageSize: number = 7;
  enabledCommentLanguages: Language[] = [
    Language.English, Language.Hindi, Language.Indonesian,
    Language.Nepali, Language.Urdu
  ];
  primaryCommentLanguage: Language = Language.English;
  cangjieVariant: CangjieVariant = CangjieVariant.Cangjie5;
  inputMemoryOn: boolean = true;

  // Keyboard / feedback
  hapticFeedback: boolean = true;
  soundFeedback: boolean = false;
  keyPreview: boolean = true;
  autoCapitalization: boolean = true;
  doubleSpaceFullStop: boolean = true;
  symbolsOnQWERTY: boolean = true;
  showRomanization: boolean = true;
  showReverseLookup: boolean = false;
  candidateFontSize: number = 18;
  candidateGap: number = 8;
  interfaceLanguage: string = 'zh';

  isCommentLanguageEnabled(language: Language): boolean {
    return this.enabledCommentLanguages.includes(language);
  }

  toggleCommentLanguage(language: Language, enabled: boolean): void {
    if (enabled) {
      if (!this.enabledCommentLanguages.includes(language)) {
        this.enabledCommentLanguages.push(language);
      }
    } else {
      this.enabledCommentLanguages = this.enabledCommentLanguages.filter(
        (item: Language) => item !== language
      );
    }
  }

  clone(): Settings {
    const copy = new Settings();
    copy.characterStandard = this.characterStandard;
    copy.characterForm = this.characterForm;
    copy.punctuationForm = this.punctuationForm;
    copy.inputMethodMode = this.inputMethodMode;
    copy.emojiSuggestions = this.emojiSuggestions;
    copy.candidatePageSize = this.candidatePageSize;
    copy.enabledCommentLanguages = this.enabledCommentLanguages.slice();
    copy.primaryCommentLanguage = this.primaryCommentLanguage;
    copy.cangjieVariant = this.cangjieVariant;
    copy.inputMemoryOn = this.inputMemoryOn;
    copy.hapticFeedback = this.hapticFeedback;
    copy.soundFeedback = this.soundFeedback;
    copy.keyPreview = this.keyPreview;
    copy.autoCapitalization = this.autoCapitalization;
    copy.doubleSpaceFullStop = this.doubleSpaceFullStop;
    copy.symbolsOnQWERTY = this.symbolsOnQWERTY;
    copy.showRomanization = this.showRomanization;
    copy.showReverseLookup = this.showReverseLookup;
    copy.candidateFontSize = this.candidateFontSize;
    copy.candidateGap = this.candidateGap;
    copy.interfaceLanguage = this.interfaceLanguage;
    return copy;
  }
}
