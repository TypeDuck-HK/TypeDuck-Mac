# TypeDuck for HarmonyOS

TypeDuck 打得粵拼輸入法嘅 HarmonyOS 原生移植，由 **Keenran Lee** 移植。手機版沿用 Android 版嘅鍵盤輸入體驗，PC / 2in1 版沿用 macOS 版嘅候選窗、實體鍵盤操作同設定視窗效果。

- 原生 ArkTS / ArkUI，無 WebView、無 Android 相容層。
- 以 HarmonyOS `InputMethodExtensionAbility` 實作系統輸入法。
- 內置離線 SQLite 粵拼詞庫（127,143 條詞語 / 44.9 MiB），首次啟動由 rawfile 複製到 sandbox。
- 手機：QWERTY / 數字 / 符號鍵盤、候選列（粵拼 + 漢字 + 英文提示同時顯示）、長按符號、粵拼聲調、縮寫、反查、繁簡轉換、輸入記憶。
- 輸入記憶：選過嘅字詞會學習並按使用次數提前（沿用上游 CoreIME 的 UserLexicon 行為）。
- 首音節短語匹配：輸入 `ko` 即出「可惱也」，同 Windows / Rime 版一致（毋須打全 `ko naau je`）。
- PC / 2in1：`FLAG_CANDIDATE` 浮動候選窗、實體鍵盤操作、Mac 風格設定側欄、數字選字、方向鍵 / Tab / PageUp / PageDown 翻頁、Ctrl+Shift+` 選項。
- 完整移植 CoreIME 查詢邏輯：粵拼、縮寫、聲調、分音節、反查（粵拼 / 倉頡 / 速成 / 筆畫 / 拆字）、Emoji / 符號建議、繁簡轉換、用家詞庫。

## 移植作者

- **Keenran Lee** — HarmonyOS / ArkTS / ArkUI 移植：CoreIME 引擎、SQLite 詞庫、手機鍵盤、PC 候選窗、設定介面。

## 已生成 HAP

```text
包名（Bundle name）: hk.eduhk.typeduck.ime
dist/TypeDuck-HarmonyOS-2.0.0-signed.hap    47,992,956 bytes
SHA-256: D4D25AD137F764BA303AE21D09F9032F349024FC167348A98A429E35CECD61DF
```

另有 `dist/TypeDuck-HarmonyOS-2.0.0-unsigned.hap`，方便自行換簽名。

包名符合 AGC「HarmonyOS 應用」規範：至少三段、只含英文字母 / 數字 / 下劃線，且沒有把 `harmony`、`ohos`、`system` 等保留詞作為獨立一段。在 AGC 建立應用時必須填同一個包名，建立後不可修改。

已用 HarmonyOS Command Line Tools 6.1.1 / SDK API 24 / Hvigor 6.24.1 成功編譯，並用 `hap-sign-tool verify-app` 驗證簽名通過。**簽名使用 SDK 內 OpenHarmony 測試憑證**；零售 HarmonyOS 真機通常需要華為開發者自動簽名，詳見 `signing/README.md` 與 `docs/BUILD.md`。

```powershell
# 重建 + 重新簽名（本機工具路徑見 tools/build_hap.ps1）
powershell -ExecutionPolicy Bypass -File tools\build_hap.ps1
```

## 快速開始

```powershell
# 1. 產生詞庫（已隨專案提供，如無需修改可跳過）
python tools/build_database.py

# 2. 用 DevEco Studio 開啟本目錄，設定 signingConfig 後 Build HAP
#    建議 DevEco Studio 5.0.5 或以上，HarmonyOS SDK API 15+
```

安裝後到「設定 → 語言和輸入法」啟用 **TypeDuck 打得粵拼輸入法**，再喺輸入框切換鍵盤。

## 目錄

| 路徑 | 說明 |
| --- | --- |
| `entry/src/main/ets/core/` | 與平台無關的粵拼引擎、分詞、候選、繁簡轉換、輸入狀態機 |
| `entry/src/main/ets/common/` | RDB 包裝、偏好設定、服務單例 |
| `entry/src/main/ets/inputmethod/` | `InputMethodExtensionAbility`、面板、實體鍵盤事件 |
| `entry/src/main/ets/pages/Keyboard.ets` | 手機軟鍵盤 |
| `entry/src/main/ets/pages/CandidatePanel.ets` | PC / 2in1 候選窗 |
| `entry/src/main/ets/pages/Index.ets` | 設定、鍵盤測試、說明、關於、首次啟動引導 |
| `entry/src/main/resources/rawfile/imedb.sqlite3` | 離線詞庫 |
| `tools/build_database.py` | 由上游純文字資源重建詞庫 |
| `tests/` | Node.js 引擎 / 狀態機測試（非 HarmonyOS 執行） |

## 測試

```powershell
npm install
npx tsx --experimental-sqlite tests/engine.test.ts
npx tsx --experimental-sqlite tests/session.test.ts
npx tsx --experimental-sqlite tests/memory.test.ts
npx tsx --experimental-sqlite tests/quality.test.ts
```

Node 22 需要 `--experimental-sqlite`（`tests` 內嘅指令已預期此開關）。

## 驗證狀態

- Node 22 + SQLite 測試通過：分詞、粵拼候選、聲調、縮寫、繁簡、反查、Emoji、用家詞庫、InputSession 分頁 / 選字。
- **HarmonyOS 編譯成功**：Command Line Tools 6.1.1（API 24）+ Hvigor 6.24.1 產出 `entry-default-unsigned.hap`，`dist/` 內的 signed HAP 已通過 `verify-app`。
- **未在 HarmonyOS 真機 / 模擬器安裝**：本機沒有連接裝置（`hdc list targets` 為空）。面板高度、導航欄避讓、PC 候選窗定位仍需真機驗證。
- 真機安裝若提示憑證不受信任，請用 DevEco Studio 的華為帳號自動簽名替換 `signing/` 測試憑證。

## 文件

- [移植設計](docs/PORTING.md)
- [功能對照](docs/FEATURES.md)
- [建置與簽名](docs/BUILD.md)
- [測試](docs/TESTING.md)
- [授權與致謝](docs/NOTICE.md)

## 授權

本移植以 **GPL-3.0-or-later** 發佈，與上游 TypeDuck-Android（Trime 系）授權相容。詞庫資料源自 TypeDuck schema（CC-BY-4.0）及 TypeDuck 專案，詳見 `docs/NOTICE.md`。

TypeDuck 原名、商標及資料版權屬香港教育大學 TypeDuck 團隊所有；本專案由 **Keenran Lee** 移植，並非官方 HarmonyOS 版本。
