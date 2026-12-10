import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';
import {
  CangjieVariant, CharacterForm, CharacterStandard, InputMethodMode, Language,
  PunctuationForm, languageFromName, languageName
} from '../core/Model';
import { Settings } from '../core/Settings';

const STORE_NAME: string = 'typeduck_settings';

export class SettingsStore {
  static async load(context: common.Context): Promise<Settings> {
    const settings = new Settings();
    try {
      const store = await preferences.getPreferences(context, STORE_NAME);
      settings.characterStandard = numberValue(
        await store.get('characterStandard', CharacterStandard.Traditional),
        CharacterStandard.Traditional
      ) as CharacterStandard;
      settings.characterForm = numberValue(
        await store.get('characterForm', CharacterForm.HalfWidth),
        CharacterForm.HalfWidth
      ) as CharacterForm;
      settings.punctuationForm = numberValue(
        await store.get('punctuationForm', PunctuationForm.Cantonese),
        PunctuationForm.Cantonese
      ) as PunctuationForm;
      settings.inputMethodMode = numberValue(
        await store.get('inputMethodMode', InputMethodMode.Cantonese),
        InputMethodMode.Cantonese
      ) as InputMethodMode;
      settings.emojiSuggestions = booleanValue(await store.get('emojiSuggestions', false), false);
      settings.candidatePageSize = numberValue(await store.get('candidatePageSize', 7), 7);
      settings.primaryCommentLanguage = languageValue(
        await store.get('primaryCommentLanguage', 'English')
      );
      settings.enabledCommentLanguages = languagesValue(
        await store.get('enabledCommentLanguages', 'English,Hindi,Indonesian,Nepali,Urdu')
      );
      settings.cangjieVariant = numberValue(
        await store.get('cangjieVariant', CangjieVariant.Cangjie5),
        CangjieVariant.Cangjie5
      ) as CangjieVariant;
      settings.inputMemoryOn = booleanValue(await store.get('inputMemoryOn', true), true);
      settings.hapticFeedback = booleanValue(await store.get('hapticFeedback', true), true);
      settings.soundFeedback = booleanValue(await store.get('soundFeedback', false), false);
      settings.keyPreview = booleanValue(await store.get('keyPreview', true), true);
      settings.autoCapitalization = booleanValue(await store.get('autoCapitalization', true), true);
      settings.doubleSpaceFullStop = booleanValue(await store.get('doubleSpaceFullStop', true), true);
      settings.symbolsOnQWERTY = booleanValue(await store.get('symbolsOnQWERTY', true), true);
      settings.showRomanization = booleanValue(await store.get('showRomanization', true), true);
      settings.showReverseLookup = booleanValue(await store.get('showReverseLookup', false), false);
      settings.candidateFontSize = numberValue(await store.get('candidateFontSize', 18), 18);
      settings.candidateGap = numberValue(await store.get('candidateGap', 8), 8);
      settings.interfaceLanguage = stringValue(await store.get('interfaceLanguage', 'zh'), 'zh');
      if (settings.candidatePageSize < 1 || settings.candidatePageSize > 10) {
        settings.candidatePageSize = 7;
      }
      return settings;
    } catch (error) {
      return settings;
    }
  }

  static async save(context: common.Context, settings: Settings): Promise<void> {
    try {
      const store = await preferences.getPreferences(context, STORE_NAME);
      await store.put('characterStandard', settings.characterStandard);
      await store.put('characterForm', settings.characterForm);
      await store.put('punctuationForm', settings.punctuationForm);
      await store.put('inputMethodMode', settings.inputMethodMode);
      await store.put('emojiSuggestions', settings.emojiSuggestions);
      await store.put('candidatePageSize', settings.candidatePageSize);
      await store.put('primaryCommentLanguage', languageName(settings.primaryCommentLanguage));
      const languages: string[] = [];
      for (const language of settings.enabledCommentLanguages) {
        languages.push(languageName(language));
      }
      await store.put('enabledCommentLanguages', languages.join(','));
      await store.put('cangjieVariant', settings.cangjieVariant);
      await store.put('inputMemoryOn', settings.inputMemoryOn);
      await store.put('hapticFeedback', settings.hapticFeedback);
      await store.put('soundFeedback', settings.soundFeedback);
      await store.put('keyPreview', settings.keyPreview);
      await store.put('autoCapitalization', settings.autoCapitalization);
      await store.put('doubleSpaceFullStop', settings.doubleSpaceFullStop);
      await store.put('symbolsOnQWERTY', settings.symbolsOnQWERTY);
      await store.put('showRomanization', settings.showRomanization);
      await store.put('showReverseLookup', settings.showReverseLookup);
      await store.put('candidateFontSize', settings.candidateFontSize);
      await store.put('candidateGap', settings.candidateGap);
      await store.put('interfaceLanguage', settings.interfaceLanguage);
      await store.flush();
    } catch (error) {
      // Settings persistence is best-effort; never break input over it.
    }
  }
}

function numberValue(value: preferences.ValueType, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}

function booleanValue(value: preferences.ValueType, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function stringValue(value: preferences.ValueType, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function languageValue(value: preferences.ValueType): Language {
  const name = stringValue(value, 'English');
  const language = languageFromName(name);
  return language === undefined ? Language.English : language;
}

function languagesValue(value: preferences.ValueType): Language[] {
  const text = stringValue(value, 'English,Hindi,Indonesian,Nepali,Urdu');
  const result: Language[] = [];
  for (const name of text.split(',')) {
    const language = languageFromName(name.trim());
    if (language !== undefined && !result.includes(language)) {
      result.push(language);
    }
  }
  return result;
}
