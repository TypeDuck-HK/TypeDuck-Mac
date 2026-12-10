# 授權與致謝

本專案是 TypeDuck 的 HarmonyOS 移植，由 **Keenran Lee** 移植，不是香港教育大學的官方產品。

## 上游

- **TypeDuck-Android** — https://github.com/TypeDuck-HK/TypeDuck-Android
  - GPL-3.0
  - Trime 系 Android 輸入法框架；本專案參考其鍵盤交互、偏好設定與 onboarding。
- **TypeDuck-Mac** — https://github.com/TypeDuck-HK/TypeDuck-Mac
  - 上游 repo 未附 LICENSE 檔；本專案只參考其 CoreIME 行為與資料格式，並以 GPL-3.0 釋出整體移植。
  - CoreIME 的候選、反查、繁簡、用家詞庫邏輯是本專案 ArkTS 引擎的行為參考。
- **TypeDuck-Web** — https://github.com/TypeDuck-HK/TypeDuck-Web
  - BSD-3-Clause
  - 參考其產品文案與部分 UI 概念。
- **TypeDuck schema** — https://github.com/TypeDuck-HK/schema
  - CC-BY-4.0
  - 粵拼詞庫、粵拼 schema、反查資料來源。
- **Trime / RIME** — GPL-3.0
  - Android 版鍵盤配置與 long-press 行為參考。

## 資料

`tools/data/` 與 `entry/src/main/resources/rawfile/imedb.sqlite3` 由 TypeDuck 上游的 `data.csv`、`cangjie3/5.txt`、`stroke.txt`、`structure.txt`、`pinyin*.txt`、`symbol.txt`、`t2s.txt`、`skin-tone-mapping.txt`、`syllable.txt` 編譯而來。這些資料的版權屬原貢獻者；依 CC-BY-4.0 / 上游授權使用，並在此保留 attribution。

`Phrases.ts` 由 `CoreIME/Simplifier.swift` 的詞組表提取，屬上游 TypeDuck 專案。

## 商標

TypeDuck、打得粵拼輸入法、香港教育大學名稱及相關標誌屬其權利人所有。本專案使用名稱僅作說明移植來源，不代表背書。

## 本專案

- 源碼：GPL-3.0-or-later（見 `LICENSE`）
- **Keenran Lee** — HarmonyOS / ArkTS / ArkUI 移植作者。
