# 移植設計

## 目標

把 TypeDuck 嘅粵拼輸入體驗帶到 HarmonyOS NEXT：

- 手機 / 平板：參考 `TypeDuck-Android`（Trime 系）嘅軟鍵盤、候選列、長按符號、工具列。
- PC / 2in1：參考 `TypeDuck-Mac` 嘅浮動候選窗、實體鍵盤快捷鍵、Mac 風格設定視窗。

## 為何不用 librime

Android 版以 librime + OpenCC + 自訂 schema 為核心，需要為 OHOS NDK 交叉編譯 Boost、leveldb、marisa-trie、yaml-cpp、OpenCC 等依賴。macOS 版（v2）已將核心改為 **純 SQLite 查詢引擎**（`CoreIME`），字典由 `data.csv` 預先編譯成 `imedb.sqlite3`，唔再依賴 librime。

本移植採用 macOS v2 嘅資料模型：

1. 用 Python 重寫 `Preparing` 管線，將 `data.csv`、`cangjie*.txt`、`stroke.txt`、`structure.txt`、`pinyin*.txt`、`symbol.txt`、`t2s.txt` 編譯成單一 SQLite。
2. 將 `CoreIME` 嘅查詢 / 分詞 / 候選 / 繁簡轉換邏輯移植為 ArkTS（`entry/src/main/ets/core`）。
3. HarmonyOS 用 `@kit.ArkData` 的 `relationalStore` 讀取同一個 SQLite；唔需要 native `.so`，手機同 PC 共用同一份引擎。

好處：

- 無 ABI / NDK 依賴，HAP 可以直接在 phone / tablet / 2in1 安裝。
- 詞庫可獨立更新，唔需要重新編譯。
- 與 macOS v2 的候選排序、反查、輸入記憶行為一致。

## 資料庫

`tools/build_database.py` 產生的 `imedb.sqlite3`：

| Table | 用途 |
| --- | --- |
| `lexicontable` | 127k 詞語、粵拼、詞頻、翻譯提示、標籤 |
| `cangjietable` | 單字倉頡三代 / 五代編碼 |
| `quicktable` | 單字及詞語速成編碼 |
| `stroketable` | 單字筆畫編碼 |
| `t2stable` | 繁 → 簡單字表 |
| `structuretable` | 拆字 / 兩分反查 |
| `pinyintable` | 普通話拼音反查 |
| `symboltable` | Emoji / 符號 + 粵語讀音 |
| `emojiskinmapping` | Emoji 膚色對應 |
| `syllabletable` | 粵拼音節分詞 |
| `pinyinsyllabletable` | 普通話音節分詞 |

上游 Swift 用 `String.hash` 作 SQLite key；Swift Hasher 在部分版本會加隨機種子，不適合跨進程資料庫。本移植統一使用 **FNV-1a 32-bit**（`core/Hash.ts` 與 `build_database.py` 完全一致），確保 generator 與 runtime 的 key 相同。所有 key 只用 ASCII 或 UTF-16 code unit，無碰撞問題。

## 手機輸入法

`inputmethod/InputMethodService.ets` 繼承 `InputMethodExtensionAbility`，`KeyboardController`：

- `PanelType.SOFT_KEYBOARD` + `PanelFlag.FLG_FIXED`，建立固定底部面板。
- `panel.setUiContent('pages/Keyboard')` 載入 ArkUI 鍵盤。
- `on('inputStart')` 取得 `InputClient`；用 `setPreviewText` 顯示粵拼 composition，`finishTextPreview` 上屏候選。
- `on('inputStop')` 清 preview、釋放 client。
- 軟鍵盤按鍵直接驅動 `InputSession`，與 PC 實體鍵盤共用同一狀態機。

## PC / 2in1

- `deviceInfo.deviceType === '2in1'` 時使用 `PanelFlag.FLAG_CANDIDATE`（API 15+），建立不搶焦點的浮動候選窗。
- `pages/CandidatePanel.ets` 顯示 Mac 風格的垂直候選列表、粵拼、翻譯提示、用家詞標記、選項清單。
- `KeyboardDelegate.on('keyEvent')` 接收實體鍵盤，映射至 `InputSession`：
  - 字母 / 數字 / 標點 / 空白 / Enter / Backspace / Esc / 方向鍵 / Tab / PageUp / PageDown / Home。
  - `Ctrl+Shift+\`` 或 F4 開選項；`Ctrl+Shift+U` 清 buffer；`Ctrl+Shift+Backspace` 刪除學習詞。
- `cursorContextChange` + `getCallingWindowInfo` 把候選窗定位到 caret 附近，並避開螢幕邊界。

## 引擎

`core/Engine.ts` 是 `CoreIME/Engine.swift`、`Lookup.swift`、`Segmentor.swift`、`Cangjie.swift`、`Quick.swift`、`Stroke.swift`、`Structure.swift`、`Pinyin.swift`、`Emoji.swift` 的 ArkTS 移植，保留：

- 單字 / 詞語 ping match、shortcut match、strict match。
- 前綴縮寫、尾音縮寫、分音節、tone conversion。
- `a` / `o` / `m` 特例、`mama` / `mami` 特例。
- 聲調過濾（v/x/q/vv/xx/qq）。
- 分音節 `'` 過濾。
- 反查：粵拼、倉頡 3/5、速成 3/5、筆畫、拆字、普通話拼音。
- Emoji / 符號建議與膚色對應。
- 繁簡轉換：t2s 單字表 + 276 條詞組例外。
- 用家詞庫（獨立 `typeduck_user.db`，`frequency` 排序，最多 5 個）。

`core/InputSession.ts` 是 `TypeDuckInputController.swift` 的 UI 無關狀態機：buffer、候選、分頁、highlight、選字 aftercare、輸入記憶合併、選項、快捷鍵。

## 與上游差異

- 用 FNV-1a 取代 Swift Hasher，資料庫需由本專案 generator 重建（已附）。
- 手機鍵盤以 ArkUI 重寫，保留 Android 版的 QWERTY / 符號頁 / 長按符號 / 候選列交互；Trime 的 theme YAML、字體、音效、剪貼簿、草稿等高階自訂功能未完整移植。
- PC 候選窗以 ArkUI 重寫，保留 Mac 版的垂直候選、數字選字、快捷鍵、選項面板；Material blur / NSPanel 的視覺效果以 ArkUI 圓角、半透明、shadow 近似。
- 輸入法面板的系統避讓、摺疊屏、懸浮鍵盤等 HarmonyOS 特有形态仍需真機微調。
