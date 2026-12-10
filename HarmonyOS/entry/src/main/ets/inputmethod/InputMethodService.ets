import { InputMethodExtensionAbility } from '@kit.IMEKit';
import { Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { typeduckKeyboardController } from './KeyboardController';

const TAG: string = 'TypeDuckIME';

export default class TypeDuckInputMethod extends InputMethodExtensionAbility {
  onCreate(want: Want): void {
    hilog.info(0x0000, TAG, 'onCreate %{public}s', want.abilityName);
    typeduckKeyboardController.onCreate(this.context);
  }

  onDestroy(): void {
    hilog.info(0x0000, TAG, 'onDestroy');
    typeduckKeyboardController.onDestroy();
  }
}
