# 功能對照

## 手機（參考 TypeDuck-Android）

| 功能 | 狀態 | 備註 |
| --- | --- | --- |
| 系統輸入法（IME） | ✅ | `InputMethodExtensionAbility` |
| QWERTY 粵拼鍵盤 | ✅ | 10 列對齊、Shift、Backspace、Enter、Space |
| 候選列 | ✅ | 橫向滾動、數字選字、粵拼 + 漢字 + 英文提示同時顯示 |
| 數字 / 符號鍵盤 | ✅ | 數字頁、符號頁 1 / 2 |
| 長按字母輸入數字 / 標點 | ✅ | 與 Trime 預設 long_click 對應 |
| 粵拼聲調 v/x/q/vv/xx/qq | ✅ | 引擎層 |
| 縮寫輸入（dlpou） | ✅ | 引擎層 |
| 分音節 `'` | ✅ | 引擎層 |
| 繁 / 簡切換 | ✅ | 工具列 chip、選項 |
| 中 / EN 模式 | ✅ | ABC 模式直接上屏字母 |
| 粵語 / 英文標點 | ✅ | 工具列 chip |
| 表情建議 | ✅ | 可選 |
| 反查（粵拼 / 倉頡 / 速成 / 筆畫 / 拆字） | ✅ | 對應 `` ` `` 前綴 |
| 輸入記憶 | ✅ | 選過的字詞按使用次數提前（沿用 CoreIME UserLexicon） |
| 首音節短語匹配 | ✅ | 輸入 `ko` 即出「可惱也」，對齊 Windows / Rime 版 |
| 按鍵震動 | ✅ | 可關閉 |
| 按鍵音效 | ⬜ | 預留設定；未打包音效資源 |
| 按鍵預覽 | ✅ | 按下時在候選列右側顯示放大提示 |
| 主題 / 字體 / 音效主題 | ⬜ | Android Trime 遺留功能，未移植 |
| 剪貼簿 / 草稿 / 符號歷史 | ⬜ | Android Trime 遺留功能，未移植 |
| 10 鍵 / 雙拼 / 首尾碼 schema | ⬜ | 目前預設 QWERTY 粵拼；資料庫已預留 syllable 表 |

## PC / 2in1（參考 TypeDuck-Mac）

| 功能 | 狀態 | 備註 |
| --- | --- | --- |
| 實體鍵盤輸入法 | ✅ | `KeyboardDelegate.keyEvent` |
| 浮動候選窗 | ✅ | `FLAG_CANDIDATE`（API 15+） |
| 垂直候選 + 粵拼 + 注釋 | ✅ | ArkUI 候選窗 |
| 數字 1–0 選字 | ✅ | |
| Space 選第一個候選 | ✅ | |
| 方向鍵 / Tab / PageUp / PageDown | ✅ | 分頁與 highlight |
| Esc 取消 | ✅ | |
| Shift+Enter 輸出粵拼 | ✅ | |
| Ctrl+Shift+Backspace 刪除學習詞 | ✅ | |
| Ctrl+Shift+` / F4 選項 | ✅ | 繁簡、半全形、標點、Emoji |
| 繁簡轉換 | ✅ | 單字表 + 詞組例外 |
| 反查 | ✅ | 粵拼 / 倉頡 / 速成 / 筆畫 / 拆字 |
| 普通話拼音反查 | ✅ | |
| Emoji / 符號建議 | ✅ | |
| 用家詞庫 | ✅ | |
| Mac 側欄設定視窗 | ✅ | ArkUI 自適應側欄 |
| 候選窗跟隨 caret | ✅ | `cursorContextChange` + `getCallingWindowInfo` |
| 多螢幕 / 螢幕縮放 | ⚠️ | 已做基本邊界避讓；多屏需真機驗證 |
| 菜單欄輸入法選單 | ⚠️ | HarmonyOS 由系統輸入法選單管理；App 內提供設定 |
| 注音 / 粵拼鍵盤顯示 | ✅ | 候選窗顯示 romanization |
| 粵拼輸入法圖標 | ✅ | 使用上游 icon |

## 共通

| 功能 | 狀態 |
| --- | --- |
| 離線詞庫 | ✅ |
| 首次啟動引導 | ✅ |
| 界面語言（中文 / English） | ✅ |
| 顯示語言 / 主要提示語言 | ✅ |
| 候選每頁數量 1–10 | ✅ |
| 反查字型（倉頡 3/5、速成 3/5） | ✅ |
| 鍵盤測試輸入框 | ✅ |
| 官網 / GitHub 連結 | ✅ |
| 無網絡權限 | ✅ |
