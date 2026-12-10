# 測試

本目錄的 Node 測試用於驗證 **與平台無關的引擎和狀態機**，不需要 HarmonyOS SDK。

## 前置

```powershell
npm install
```

Node 22 的 `node:sqlite` 仍是 experimental，需要 `--experimental-sqlite`。`tsx` 會轉譯 TypeScript。

## 執行

```powershell
npx tsx --experimental-sqlite tests/engine.test.ts
npx tsx --experimental-sqlite tests/session.test.ts
npx tsx --experimental-sqlite tests/memory.test.ts
npx tsx --experimental-sqlite tests/quality.test.ts
```

- `engine.test.ts`：`si`、`siv`、`mama`、`dlpou`、`neihou`、`mukdaan`、Emoji、反查。
- `session.test.ts`：輸入 → 候選 → 空白選字、聲調過濾、數字選字、連按空白、`lmukdaan` 拆字反查、繁簡 / 標點選項。
- `memory.test.ts`：確認選字後，下一次同音輸入會把學習詞排在第一位。
- `quality.test.ts`：輸出 `tests/quality-report.json`，覆蓋詞語、繁簡、拆字、倉頡、筆畫。

## 已驗證樣例

| 輸入 | 首選 |
| --- | --- |
| `neihou` | 你好 (`nei5 hou2`) |
| `sik6faan6` | 食飯 (`sik6 faan6`) |
| `mama` | 媽媽 (`maa4 maa1`) |
| `dlpou` | 特朗普 (`dak6 long5 pou2`) |
| `siv` | 所有候選均為第一聲 |
| `lmukdaan` | 查 (`caa4`) |
| 倉頡 `d` | 木 (`muk6`) |
| 筆畫 `w` | 一 (`jat1`) |
| 繁簡 | 食飯 → 食饭 |

## 注意

`tests/*.sqlite3` 是測試產生的用家詞庫，已被 `.gitignore` 忽略。刪除後重新執行即可。
