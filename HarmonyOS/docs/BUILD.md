# 建置、簽名與安裝

## 需求

- DevEco Studio 5.0.5+，或 HarmonyOS Command Line Tools 6.1.1+
- HarmonyOS SDK API 15+（本機使用 API 24 編譯，`compatibleSdkVersion` 仍為 15）
- Windows / macOS 均可
- 用於真機安裝的 HarmonyOS 簽名設定（自動簽名或手動 profile）

本專案 `build-profile.json5` 使用：

```json5
"compileSdkVersion": "6.1.1(24)",
"compatibleSdkVersion": "5.0.3(15)",
"targetSdkVersion": "5.0.3(15)",
"runtimeOS": "HarmonyOS"
```

PC / 2in1 的 `FLAG_CANDIDATE` 需要 API 15+；手機 API 15 亦可運行。

## 已在本機完成的命令列建置

```powershell
$env:HVIGOR_USER_HOME = "D:\hmos\hvigor-home"
$env:DEVECO_NODE_HOME = "C:\Program Files\nodejs"
$env:DEVECO_SDK_HOME = "D:\hmos\command-line-tools\sdk"
$env:JAVA_HOME = "D:\jre17\jdk-17.0.21.1+2-jre"
$env:PATH = "$env:JAVA_HOME\bin;$env:DEVECO_NODE_HOME;D:\hmos\command-line-tools\bin;$env:PATH"

hvigorw.bat assembleHap --mode module -p product=default -p module=entry@default --no-daemon
```

產物：

```text
entry/build/default/outputs/default/entry-default-unsigned.hap
dist/TypeDuck-HarmonyOS-2.0.0-signed.hap
```

專案提供一鍵腳本：

```powershell
powershell -ExecutionPolicy Bypass -File tools\build_hap.ps1
```

它會編譯、用 `signing/` 的測試憑證簽名、執行 `verify-app`，再複製到 `dist/`。

> Command Line Tools 第一次使用時，若 `pnpm` 安裝失敗，可在
> `$HVIGOR_USER_HOME\wrapper\tools` 手動執行 `npm install pnpm`；
> 若出現 `Cannot find module 'typescript'`，把
> `command-line-tools\hvigor\hvigor\node_modules\typescript` 複製到
> `hvigor-ohos-plugin\node_modules\` 與 `ohpm\node_modules\`。此鏡像套件已知的
> 打包問題，不影響專案源碼。

## 開啟專案

1. DevEco Studio → **Open** → 選擇本目錄。
2. 等待 hvigor sync（首次 sync 會由 DevEco 生成 `hvigorw` wrapper 與 `oh_modules`）。
3. **File → Project Structure → Signing Configs**，勾選自動簽名或填入手動簽名資料。
4. **Build → Build Hap(s)/APP(s) → Build Hap(s)**。

如只需編譯 entry：

```powershell
# 在 DevEco 的 Terminal 中
hvigorw assembleHap --mode module -p product=default -p module=entry@default
```

（Windows 使用 `hvigorw.bat`；實際參數以 DevEco 生成的 wrapper 為準。）

## 在 AGC 建立 HarmonyOS 應用

到 [HarmonyOS 開發者中心](https://developer.huawei.com/consumer/cn/hdc-console) → **ID、證書和 Profile → APP ID → HarmonyOS → 建立**，填寫：

| 欄位 | 值 |
| --- | --- |
| 應用類型 | HarmonyOS 應用 |
| 應用名稱 | `TypeDuck`（商店顯示名；如被佔用需另取） |
| 應用包名 | `hk.eduhk.typeduck.ime` |
| 應用分類 | 應用 |
| 支持設備 | 手機、平板、PC/2in1 |
| 默認語言 | 中文（繁體） |
| 應用所屬項目 | `TypeDuck` |

注意：

- 應用包名必須與 `AppScope/app.json5` 的 `bundleName` 完全一致。
- 包名建立後**不支援修改**；如果先在 AGC 建錯，只能換新包名重新建立應用。
- 包名不能把 `oh`、`ohos`、`harmony`、`harmonyos`、`openharmony`、`system` 作獨立一段。舊包名 `hk.eduhk.typeduck.harmony` 不符合此規則，已改為 `hk.eduhk.typeduck.ime`。
- 建立 APP ID 後，用 DevEco Studio 的華為帳號自動簽名產生正式證書 / profile，再重新 Build HAP。

## 詞庫

`entry/src/main/resources/rawfile/imedb.sqlite3` 已包含（41 MiB）。如需更新：

```powershell
python tools/build_database.py
```

若修改了 `tools/data/` 的 CSV / TXT，重新執行即可。資料庫 schema 變更時請同時修改：

- `tools/build_database.py`
- `entry/src/main/ets/core/Engine.ts` 的 SQL
- `docs/PORTING.md`

## 安裝與啟用

```powershell
# hdc 位於 command-line-tools\sdk\default\openharmony\toolchains\hdc.exe
hdc install dist\TypeDuck-HarmonyOS-2.0.0-signed.hap
```

1. 系統設定 → 語言和輸入法 → 輸入法 → 啟用 **TypeDuck 打得粵拼輸入法**。
3. 允許完全存取權限（用於輸入記憶 / 個人化；本專案不連網）。
4. 在輸入框點鍵盤圖示 → 選 TypeDuck；手機亦可長按地球鍵切換。
5. 首次啟動 App 會顯示 4 步引導，可直接跳到系統輸入法設定。

## PC / 2in1

- 於 2in1 裝置安裝同一個 HAP。
- 輸入法會建立 `FLAG_CANDIDATE` 浮動候選窗；實體鍵盤直接使用。
- 如系統唔支援 `FLAG_CANDIDATE`，程式會 fallback 到 `FLG_FLOATING`。
- 多螢幕 / DPI 縮放如出現位置偏差，請在 `inputmethod/KeyboardController.ets` 的 `updatePanelPosition()` 調整。

## 已知建置注意事項

- `AppScope/app.json5` 的 `icon` 指向 `AppScope/resources/base/media/app_icon.png`；替換圖標時保持檔名。
- `entry/src/main/module.json5` 的 `requestPermissions` 只有 `ohos.permission.VIBRATE`；如要加入剪貼簿 / 音效，需補權限。
- `dist/` 的 signed HAP 使用 SDK OpenHarmony 測試憑證；零售 HarmonyOS 裝置如提示憑證不受信任，請在 DevEco 使用華為帳號自動簽名，替換 `signing/` 後重新執行 `tools\sign_hap.ps1`。
- HAP 會包含 41 MiB 詞庫；首次啟動複製到 sandbox 需時約 1–3 秒，請保留 loading 狀態。
- 若要減少 HAP 体积，可將詞庫改為 gzip + 首次解壓（需同步修改 `RdbDatabase.ensureSeeded`）。
