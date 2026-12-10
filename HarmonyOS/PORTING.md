# TypeDuck for HarmonyOS

This directory contains a native HarmonyOS (ArkTS / ArkUI) port of TypeDuck,
developed by **Keenran Lee**. It implements the system input method through
`InputMethodExtensionAbility`, without a WebView or an Android compatibility
layer.

## What is included

- Phone / tablet soft keyboard with the TypeDuck-Android layout and candidate
  behaviour (Jyutping + Hanzi + English glosses).
- PC / 2in1 floating candidate window and hardware-keyboard workflow in the
  style of TypeDuck-Mac.
- Offline SQLite lexicon generated from the upstream TypeDuck data.
- Jyutping tones, abbreviations, reverse lookup (Cangjie / Quick / Stroke /
  Structure), traditional/simplified conversion, emoji suggestions, user
  lexicon and input memory.
- First-syllable phrase matching, so typing `ko` offers 可惱也 without the full
  `ko naau je` (matching the Windows / Rime build).

## Build

Requirements: DevEco Studio 6.1.1 with HarmonyOS SDK API 24, Hvigor 6.24.1 and
Python 3.10+.

The lexicon database is not committed. `tools/build_database.py` reads the
upstream resources from `../Preparing/Sources/Preparing/Resources` and writes
`entry/src/main/resources/rawfile/imedb.sqlite3`. `tools/build_hap.ps1`
runs it automatically when the database is missing.

```powershell
cd HarmonyOS
.\tools\build_hap.ps1 -CommandLineTools <path-to-command-line-tools> `
  -JavaHome <path-to-jre17> -HvigorUserHome <path-to-hvigor-home> -SkipSign
```

Or open `HarmonyOS/` in DevEco Studio and build/sign with the IDE. The test
HAPs under `dist/` are local artifacts and are intentionally not part of this
source tree.

## Verification

Tested on HarmonyOS 6.1.1 (API 24) phone, tablet and 2in1 emulators: candidate
display, space/number selection, arrow keys, Tab, PageUp/PageDown, Escape,
options panel, punctuation, backspace, input memory, and the first-syllable
phrase behaviour (`ko` -> 可惱也).

The 2in1 candidate panel requires the IME to be enabled in full experience
mode (`ime -e hk.eduhk.typeduck.ime -f`); basic mode cannot create candidate
panels.

## License and attribution

GPL-3.0-or-later, following the upstream TypeDuck projects. TypeDuck names,
trademarks and data remain with the TypeDuck team and their contributors. This
is an unofficial community port, not an official TypeDuck product.
