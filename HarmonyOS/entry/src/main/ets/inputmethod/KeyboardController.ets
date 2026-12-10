import {
  InputMethodExtensionContext, InputMethodSubtype, inputMethodEngine, inputMethod
} from '@kit.IMEKit';
import { display } from '@kit.ArkUI';
/**
 * TypeDuck HarmonyOS 移植 — 由 Keenran Lee 移植到 ArkTS / ArkUI。
 * InputMethodExtensionAbility controller. Ported by Keenran Lee.
 */
import { deviceInfo } from '@kit.BasicServicesKit';
import { Action, KeyCode, KeyEvent } from '@kit.InputKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { InputForm, SessionListener } from '../core/InputSession';
import { InputMethodMode } from '../core/Model';
import { PunctuationKey } from '../core/Punctuation';
import { TypeDuckService } from '../common/TypeDuckService';

const TAG: string = 'TypeDuckKeyboard';
const KEYBOARD_HEIGHT_VP: number = 296;
const CANDIDATE_WIDTH_VP: number = 360;
const CANDIDATE_ROW_VP: number = 52;
const CANDIDATE_HEADER_VP: number = 38;

class TypeDuckKeyboardController implements SessionListener {
  private context: InputMethodExtensionContext | undefined = undefined;
  private panel: inputMethodEngine.Panel | undefined = undefined;
  private inputClient: inputMethodEngine.InputClient | undefined = undefined;
  private keyboardController: inputMethodEngine.KeyboardController | undefined = undefined;
  private service: TypeDuckService | undefined = undefined;
  private desktop: boolean = false;
  private previewActive: boolean = false;
  private previewValue: string = '';
  private revision: number = 0;
  private enterKeyType: number = inputMethodEngine.ENTER_KEY_TYPE_UNSPECIFIED;
  private caretX: number = 0;
  private caretY: number = 0;
  private caretHeight: number = 0;
  private windowLeft: number = 0;
  private windowTop: number = 0;
  private consumedKeys: Set<number> = new Set<number>();
  private initialized: boolean = false;
  private operationChain: Promise<void> = Promise.resolve();

  onCreate(context: InputMethodExtensionContext): void {
    this.context = context;
    this.desktop = deviceInfo.deviceType === '2in1' || deviceInfo.deviceType === 'pc';
    AppStorage.setOrCreate('typeduckDesktop', this.desktop);
    AppStorage.setOrCreate('typeduckReady', false);
    AppStorage.setOrCreate('typeduckRevision', 0);
    AppStorage.setOrCreate('typeduckInputForm', InputForm.Cantonese);
    AppStorage.set('typeduckReady', false);
    AppStorage.set('typeduckRevision', 0);
    AppStorage.set('typeduckInputForm', InputForm.Cantonese);
    this.initService();
    this.initPanel();
    this.registerListeners();
  }

  onDestroy(): void {
    this.unregisterListeners();
    this.destroyPanel();
    if (this.service !== undefined) {
      this.service.session.clearBuffer();
    }
  }

  private async initService(): Promise<void> {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    try {
      this.service = await TypeDuckService.get(context);
      this.service.session.setListener(this);
      // The emulator/phone may still remember the legacy English subtype.
      // Always start in Cantonese; the toolbar EN chip can switch to ABC.
      if (this.service.settings.inputMethodMode === InputMethodMode.ABC) {
        this.service.settings.inputMethodMode = InputMethodMode.Cantonese;
        this.service.saveSettings();
      }
      this.initialized = true;
      AppStorage.setOrCreate('typeduckReady', true);
      AppStorage.set('typeduckReady', true);
      this.updateUI();
      this.updatePanelLayout();
      hilog.info(0x0000, TAG, 'TypeDuck engine ready');
    } catch (error) {
      const err = error as BusinessError;
      hilog.error(0x0000, TAG, 'Failed to initialize engine: %{public}s', err.message);
    }
  }

  private initPanel(): void {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    const ability = inputMethodEngine.getInputMethodAbility();
    if (this.desktop) {
      this.createDesktopPanel(ability, 0);
      return;
    }
    const panelInfo: inputMethodEngine.PanelInfo = {
      type: inputMethodEngine.PanelType.SOFT_KEYBOARD,
      flag: inputMethodEngine.PanelFlag.FLG_FIXED
    };
    ability.createPanel(context, panelInfo).then((panel: inputMethodEngine.Panel) => {
      this.panel = panel;
      this.setupPhonePanel(panel);
    }).catch((error: BusinessError) => {
      hilog.warn(0x0000, TAG, 'Fixed panel failed: code=%{public}d message=%{public}s',
        error.code, error.message);
      this.createFallbackPanel(ability);
    });
  }

  /**
   * PC / 2in1 panel: prefer the candidate window flag, then fall back through
   * the other panel kinds. Some 2in1 images only accept a subset of flags.
   */
  private desktopPanelInfo(attempt: number): inputMethodEngine.PanelInfo | undefined {
    switch (attempt) {
      case 0:
        return {
          type: inputMethodEngine.PanelType.SOFT_KEYBOARD,
          flag: inputMethodEngine.PanelFlag.FLAG_CANDIDATE
        };
      case 1:
        return {
          type: inputMethodEngine.PanelType.SOFT_KEYBOARD,
          flag: inputMethodEngine.PanelFlag.FLG_FLOATING
        };
      case 2:
        return {
          type: inputMethodEngine.PanelType.STATUS_BAR
        };
      case 3:
        return {
          type: inputMethodEngine.PanelType.SOFT_KEYBOARD
        };
      default:
        return undefined;
    }
  }

  private createDesktopPanel(ability: inputMethodEngine.InputMethodAbility, attempt: number): void {
    const context = this.context;
    if (context === undefined || this.panel !== undefined) {
      return;
    }
    const info = this.desktopPanelInfo(attempt);
    if (info === undefined) {
      hilog.error(0x0000, TAG, 'No desktop input method panel could be created');
      return;
    }
    ability.createPanel(context, info).then((panel: inputMethodEngine.Panel) => {
      hilog.info(0x0000, TAG, 'Desktop panel created (attempt %{public}d)', attempt);
      this.panel = panel;
      this.setupDesktopPanel(panel);
      this.updateUI();
    }).catch((error: BusinessError) => {
      hilog.warn(0x0000, TAG, 'Desktop panel attempt %{public}d failed: code=%{public}d message=%{public}s',
        attempt, error.code, error.message);
      this.createDesktopPanel(ability, attempt + 1);
    });
  }

  private createFallbackPanel(ability: inputMethodEngine.InputMethodAbility): void {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    const fallbackInfo: inputMethodEngine.PanelInfo = {
      type: inputMethodEngine.PanelType.SOFT_KEYBOARD,
      flag: inputMethodEngine.PanelFlag.FLG_FLOATING
    };
    ability.createPanel(context, fallbackInfo).then((panel: inputMethodEngine.Panel) => {
      this.panel = panel;
      if (this.desktop) {
        this.setupDesktopPanel(panel);
      } else {
        this.setupPhonePanel(panel);
      }
    }).catch((error: BusinessError) => {
      hilog.error(0x0000, TAG, 'Fallback panel failed: %{public}s', error.message);
    });
  }

  private setupPhonePanel(panel: inputMethodEngine.Panel): void {
    const screen = display.getDefaultDisplaySync();
    const width = screen.width;
    const height = Math.min(vp2px(KEYBOARD_HEIGHT_VP), Math.floor(screen.height * 0.62));
    panel.resize(width, height).then(() => {
      panel.moveTo(0, screen.height - height).catch((error: BusinessError) => {
        hilog.warn(0x0000, TAG, 'moveTo failed: %{public}s', error.message);
      });
      return panel.setUiContent('pages/Keyboard');
    }).then(() => {
      panel.show();
    }).catch((error: BusinessError) => {
      hilog.error(0x0000, TAG, 'Phone panel setup failed: %{public}s', error.message);
    });
  }

  private setupDesktopPanel(panel: inputMethodEngine.Panel): void {
    panel.resize(vp2px(CANDIDATE_WIDTH_VP), vp2px(CANDIDATE_HEADER_VP + CANDIDATE_ROW_VP * 6))
      .then(() => {
        return panel.setUiContent('pages/CandidatePanel');
      })
      .then(() => {
        panel.hide();
      })
      .catch((error: BusinessError) => {
        hilog.error(0x0000, TAG, 'Desktop panel setup failed: %{public}s', error.message);
      });
  }

  private registerListeners(): void {
    const ability = inputMethodEngine.getInputMethodAbility();
    ability.on('inputStart', (
      controller: inputMethodEngine.KeyboardController,
      client: inputMethodEngine.InputClient
    ) => {
      this.keyboardController = controller;
      this.inputClient = client;
      this.previewActive = false;
      this.previewValue = '';
      client.getEditorAttribute().then((attribute: inputMethodEngine.EditorAttribute) => {
        this.enterKeyType = attribute.enterKeyType;
      }).catch((error: BusinessError) => {
        hilog.warn(0x0000, TAG, 'getEditorAttribute failed: %{public}s', error.message);
      });
      client.getCallingWindowInfo().then((info: inputMethodEngine.WindowInfo) => {
        this.windowLeft = info.rect.left;
        this.windowTop = info.rect.top;
        this.updatePanelPosition();
      }).catch((error: BusinessError) => {
        hilog.warn(0x0000, TAG, 'getCallingWindowInfo failed: %{public}s', error.message);
      });
      // 桌面候选窗只在有候选时显示；这里不主动 show，交给 updatePanelLayout 决定，
      // 否则 show/hide 两个异步调用可能倒序执行，留下一个「0 個候選」的空窗。
      this.updateUI();
    });

    ability.on('inputStop', () => {
      this.previewActive = false;
      this.inputClient = undefined;
      this.keyboardController = undefined;
      this.clearPreview();
      if (this.desktop && this.panel !== undefined) {
        this.panel.hide();
      }
    });

    ability.on('setSubtype', (subtype: InputMethodSubtype) => {
      if (this.service !== undefined) {
        // Ignore the legacy typeduck_abc subtype if the system still reports it.
        // The in-keyboard EN chip owns the ABC/Cantonese switch.
        if (subtype.id === 'typeduck_abc') {
          return;
        }
        this.service.settings.inputMethodMode = InputMethodMode.Cantonese;
        this.service.saveSettings();
        this.updateUI();
      }
    });

    ability.on('keyboardShow', () => {
      if (!this.desktop && this.panel !== undefined) {
        this.panel.show();
      }
    });
    ability.on('keyboardHide', () => {
      if (!this.desktop && this.panel !== undefined) {
        this.panel.hide();
      }
    });

    const delegate = inputMethodEngine.getKeyboardDelegate();
    delegate.on('keyEvent', (event: KeyEvent) => {
      return this.handlePhysicalKey(event);
    });
    delegate.on('cursorContextChange', (x: number, y: number, height: number) => {
      this.caretX = x;
      this.caretY = y;
      this.caretHeight = height;
      this.updatePanelPosition();
    });
    delegate.on('editorAttributeChanged', (attribute: inputMethodEngine.EditorAttribute) => {
      this.enterKeyType = attribute.enterKeyType;
    });
  }

  private unregisterListeners(): void {
    const ability = inputMethodEngine.getInputMethodAbility();
    ability.off('inputStart');
    ability.off('setSubtype');
    ability.off('keyboardShow');
    ability.off('keyboardHide');
    const delegate = inputMethodEngine.getKeyboardDelegate();
    delegate.off('keyEvent');
    delegate.off('cursorContextChange');
    delegate.off('editorAttributeChanged');
  }

  private destroyPanel(): void {
    if (this.panel === undefined) {
      return;
    }
    inputMethodEngine.getInputMethodAbility().destroyPanel(this.panel)
      .catch((error: BusinessError) => {
        hilog.warn(0x0000, TAG, 'destroyPanel failed: %{public}s', error.message);
      });
    this.panel = undefined;
  }

  // -----------------------------------------------------------------
  // Physical keyboard
  // -----------------------------------------------------------------

  private handlePhysicalKey(event: KeyEvent): boolean {
    const session = this.service?.session;
    if (session === undefined) {
      return false;
    }
    if (event.action === Action.UP) {
      const handled = this.consumedKeys.has(event.key.code);
      this.consumedKeys.delete(event.key.code);
      return handled;
    }
    if (event.action !== Action.DOWN) {
      return false;
    }
    if (event.altKey || event.logoKey) {
      return false;
    }
    const code = event.key.code;
    const shift = event.shiftKey;
    const control = event.ctrlKey;

    if (control && code === KeyCode.KEYCODE_GRAVE) {
      session.toggleOptions();
      return this.consume(code);
    }
    if (control && code === KeyCode.KEYCODE_U) {
      if (session.isBuffering() || session.getInputForm() === InputForm.Options) {
        session.clearBuffer();
        return this.consume(code);
      }
      return false;
    }
    if (control && shift && (code === KeyCode.KEYCODE_DEL || code === KeyCode.KEYCODE_FORWARD_DEL)) {
      if (session.getCandidates().length === 0) {
        return false;
      }
      session.pressBackspace(true);
      return this.consume(code);
    }
    if (code === KeyCode.KEYCODE_F4) {
      session.toggleOptions();
      return this.consume(code);
    }

    if (code >= KeyCode.KEYCODE_A && code <= KeyCode.KEYCODE_Z) {
      const letter = String.fromCharCode('a'.charCodeAt(0) + (code - KeyCode.KEYCODE_A));
      session.insertLetter(shift ? letter.toUpperCase() : letter);
      return this.consume(code);
    }
    if (code >= KeyCode.KEYCODE_0 && code <= KeyCode.KEYCODE_9) {
      session.pressNumber(code - KeyCode.KEYCODE_0, shift, control && shift);
      return this.consume(code);
    }
    if (code >= KeyCode.KEYCODE_NUMPAD_0 && code <= KeyCode.KEYCODE_NUMPAD_9) {
      session.pressNumber(code - KeyCode.KEYCODE_NUMPAD_0, shift, control && shift);
      return this.consume(code);
    }

    switch (code) {
      case KeyCode.KEYCODE_SPACE:
        session.pressSpace(shift);
        return this.consume(code);
      case KeyCode.KEYCODE_ENTER:
      case KeyCode.KEYCODE_NUMPAD_ENTER:
        session.pressReturn(shift);
        return this.consume(code);
      case KeyCode.KEYCODE_DEL:
        session.pressBackspace(control);
        return this.consume(code);
      case KeyCode.KEYCODE_FORWARD_DEL:
        if (control) {
          session.pressBackspace(true);
          return this.consume(code);
        }
        return false;
      case KeyCode.KEYCODE_ESCAPE:
        if (session.isBuffering() || session.getInputForm() === InputForm.Options) {
          session.pressEscape();
          return this.consume(code);
        }
        return false;
      case KeyCode.KEYCODE_DPAD_UP:
        if (!session.isBuffering() && session.getInputForm() !== InputForm.Options) {
          return false;
        }
        session.pressArrowUp();
        return this.consume(code);
      case KeyCode.KEYCODE_DPAD_DOWN:
        if (!session.isBuffering() && session.getInputForm() !== InputForm.Options) {
          return false;
        }
        session.pressArrowDown();
        return this.consume(code);
      case KeyCode.KEYCODE_DPAD_LEFT:
        if (!session.isBuffering() && session.getInputForm() !== InputForm.Options) {
          return false;
        }
        session.pressArrowLeft();
        return this.consume(code);
      case KeyCode.KEYCODE_DPAD_RIGHT:
        if (!session.isBuffering() && session.getInputForm() !== InputForm.Options) {
          return false;
        }
        session.pressArrowRight();
        return this.consume(code);
      case KeyCode.KEYCODE_TAB:
        if (!session.isBuffering() && session.getInputForm() !== InputForm.Options) {
          return false;
        }
        session.pressTab(shift);
        return this.consume(code);
      case KeyCode.KEYCODE_PAGE_UP:
        if (!session.isBuffering()) {
          return false;
        }
        session.pressPage(true);
        return this.consume(code);
      case KeyCode.KEYCODE_PAGE_DOWN:
        if (!session.isBuffering()) {
          return false;
        }
        session.pressPage(false);
        return this.consume(code);
      case KeyCode.KEYCODE_MOVE_HOME:
        if (!session.isBuffering()) {
          return false;
        }
        session.pressHome();
        return this.consume(code);
      case KeyCode.KEYCODE_GRAVE:
        session.pressPunctuation(PunctuationKey.backquote, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_COMMA:
        session.pressPunctuation(PunctuationKey.comma, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_PERIOD:
        session.pressPunctuation(PunctuationKey.period, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_SLASH:
        session.pressPunctuation(PunctuationKey.slash, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_SEMICOLON:
        session.pressPunctuation(PunctuationKey.semicolon, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_APOSTROPHE:
        if (!shift) {
          session.insertSeparator();
        } else {
          session.pressPunctuation(PunctuationKey.quote, shift);
        }
        return this.consume(code);
      case KeyCode.KEYCODE_LEFT_BRACKET:
        session.pressPunctuation(PunctuationKey.bracketLeft, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_RIGHT_BRACKET:
        session.pressPunctuation(PunctuationKey.bracketRight, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_BACKSLASH:
        session.pressPunctuation(PunctuationKey.backSlash, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_MINUS:
        session.pressPunctuation(PunctuationKey.minus, shift);
        return this.consume(code);
      case KeyCode.KEYCODE_EQUALS:
        session.pressPunctuation(PunctuationKey.equal, shift);
        return this.consume(code);
      default:
        return false;
    }
  }

  private consume(code: number): boolean {
    this.consumedKeys.add(code);
    return true;
  }

  // -----------------------------------------------------------------
  // SessionListener
  // -----------------------------------------------------------------

  /**
   * All text-client mutations are serialized. Session callbacks are
   * synchronous, so without this queue a new preview could be set before the
   * previous candidate commit finished.
   */
  private enqueue(task: () => Promise<void>): void {
    this.operationChain = this.operationChain.then(task).catch((error: BusinessError) => {
      hilog.warn(0x0000, TAG, 'text client operation failed: %{public}s', error.message);
    });
  }

  commitText(text: string): void {
    this.enqueue(async () => {
      const client = this.inputClient;
      if (client === undefined) {
        return;
      }
      if (this.previewActive) {
        try {
          await client.setPreviewText(text, { start: -1, end: -1 });
          await client.finishTextPreview();
          this.previewActive = false;
          this.previewValue = '';
          return;
        } catch (error) {
          const err = error as BusinessError;
          hilog.warn(0x0000, TAG, 'commit via preview failed: %{public}s', err.message);
          this.previewActive = false;
        }
      }
      await client.insertText(text);
    });
  }

  deleteBackward(): void {
    this.enqueue(async () => {
      const client = this.inputClient;
      if (client === undefined) {
        return;
      }
      try {
        client.deleteForwardSync(1);
      } catch (error) {
        const err = error as BusinessError;
        hilog.warn(0x0000, TAG, 'deleteForwardSync failed: %{public}s', err.message);
        try {
          await client.deleteForward(1);
        } catch (inner) {
          const innerErr = inner as BusinessError;
          hilog.warn(0x0000, TAG, 'deleteForward failed: %{public}s', innerErr.message);
        }
      }
    });
  }

  sendEnter(): void {
    this.enqueue(async () => {
      if (this.inputClient !== undefined) {
        await this.inputClient.sendKeyFunction(this.enterKeyType);
      }
    });
  }

  setPreview(text: string): void {
    if (text.length === 0) {
      this.clearPreview();
      return;
    }
    this.enqueue(async () => {
      const client = this.inputClient;
      if (client === undefined) {
        return;
      }
      try {
        await client.setPreviewText(text, { start: -1, end: -1 });
        this.previewActive = true;
        this.previewValue = text;
      } catch (error) {
        const err = error as BusinessError;
        if (err.code === 12800011) {
          this.previewActive = false;
        }
        hilog.debug(0x0000, TAG, 'setPreviewText skipped: %{public}s', err.message);
      }
    });
  }

  clearPreview(): void {
    this.enqueue(async () => {
      const client = this.inputClient;
      if (client === undefined) {
        this.previewActive = false;
        this.previewValue = '';
        return;
      }
      if (this.previewActive) {
        try {
          await client.setPreviewText('', { start: -1, end: -1 });
          await client.finishTextPreview();
        } catch (error) {
          const err = error as BusinessError;
          hilog.debug(0x0000, TAG, 'clearPreview skipped: %{public}s', err.message);
        }
      }
      this.previewActive = false;
      this.previewValue = '';
    });
  }

  updateUI(): void {
    this.revision++;
    AppStorage.setOrCreate('typeduckRevision', this.revision);
    AppStorage.set('typeduckRevision', this.revision);
    if (this.service !== undefined) {
      AppStorage.setOrCreate('typeduckInputForm', this.service.session.getInputForm());
      AppStorage.set('typeduckInputForm', this.service.session.getInputForm());
    }
    this.updatePanelLayout();
  }

  hideKeyboard(): void {
    if (this.keyboardController !== undefined) {
      this.keyboardController.hide();
    }
  }

  openSettings(): void {
    const context = this.context;
    if (context === undefined) {
      return;
    }
    if (this.keyboardController !== undefined) {
      this.keyboardController.hide();
    }
    setTimeout(() => {
      try {
        context.startAbility({
          bundleName: 'hk.eduhk.typeduck.ime',
          abilityName: 'EntryAbility'
        }).then(() => {
          hilog.info(0x0000, TAG, 'openSettings started');
        }).catch((error: BusinessError) => {
          hilog.warn(0x0000, TAG, 'openSettings failed: %{public}s', error.message);
        });
      } catch (error) {
        hilog.warn(0x0000, TAG, 'openSettings threw: %{public}s', JSON.stringify(error));
      }
    }, 200);
  }

  switchInputMethod(): void {
    // The system globe key is preferred. This fallback cycles to the next
    // enabled third-party input method when the API is available.
    try {
      inputMethod.getSetting().getInputMethods(true).then((methods: inputMethod.InputMethodProperty[]) => {
        const current = inputMethod.getCurrentInputMethod();
        for (const method of methods) {
          if (method.name !== current.name) {
            inputMethod.switchInputMethod(method).catch((error: BusinessError) => {
              hilog.debug(0x0000, TAG, 'switchInputMethod target failed: %{public}s', error.message);
            });
            return;
          }
        }
      }).catch((error: BusinessError) => {
        hilog.debug(0x0000, TAG, 'switchInputMethod failed: %{public}s', error.message);
      });
    } catch (error) {
      hilog.debug(0x0000, TAG, 'switchInputMethod threw: %{public}s', JSON.stringify(error));
    }
  }

  settingsChanged(): void {
    if (this.service !== undefined) {
      this.service.saveSettings();
    }
  }

  notify(message: string): void {
    hilog.info(0x0000, TAG, '%{public}s', message);
  }

  // -----------------------------------------------------------------
  // Panel sizing / positioning
  // -----------------------------------------------------------------

  private updatePanelLayout(): void {
    if (this.panel === undefined || this.service === undefined) {
      return;
    }
    if (!this.desktop) {
      return;
    }
    const session = this.service.session;
    if (session.getInputForm() === InputForm.Options) {
      const count = session.getOptions().length;
      const height = vp2px(CANDIDATE_HEADER_VP + CANDIDATE_ROW_VP * count);
      this.panel.resize(vp2px(CANDIDATE_WIDTH_VP), height)
        .then(() => {
          this.panel?.show();
          this.updatePanelPosition();
        })
        .catch((error: BusinessError) => {
          hilog.warn(0x0000, TAG, 'resize options panel failed: %{public}s', error.message);
        });
      return;
    }
    const count = session.getDisplayCandidates().length;
    if (count === 0) {
      this.panel.hide();
      return;
    }
    const height = vp2px(CANDIDATE_HEADER_VP + CANDIDATE_ROW_VP * count);
    this.panel.resize(vp2px(CANDIDATE_WIDTH_VP), height)
      .then(() => {
        this.panel?.show();
        this.updatePanelPosition();
      })
      .catch((error: BusinessError) => {
        hilog.warn(0x0000, TAG, 'resize candidate panel failed: %{public}s', error.message);
      });
  }

  private updatePanelPosition(): void {
    if (!this.desktop || this.panel === undefined || this.service === undefined) {
      return;
    }
    const screen = display.getDefaultDisplaySync();
    const width = vp2px(CANDIDATE_WIDTH_VP);
    const height = vp2px(
      CANDIDATE_HEADER_VP + CANDIDATE_ROW_VP * Math.max(1,
        this.service.session.getDisplayCandidates().length)
    );
    let x = this.windowLeft + this.caretX;
    let y = this.windowTop + this.caretY + this.caretHeight + vp2px(6);
    if (x + width > screen.width) {
      x = Math.max(0, screen.width - width - vp2px(8));
    }
    if (y + height > screen.height) {
      y = Math.max(0, this.windowTop + this.caretY - height - vp2px(6));
    }
    this.panel.moveTo(x, y).catch((error: BusinessError) => {
      hilog.debug(0x0000, TAG, 'moveTo candidate panel failed: %{public}s', error.message);
    });
  }
}

export const typeduckKeyboardController: TypeDuckKeyboardController =
  new TypeDuckKeyboardController();
