# tools

## build_database.py

Rebuilds `entry/src/main/resources/rawfile/imedb.sqlite3` from `tools/data/`.

```powershell
python tools/build_database.py
python tools/build_database.py --output tools/out/imedb.sqlite3
```

`tools/data/` comes from TypeDuck-Mac `Preparing/Sources/Preparing/Resources/`. The
script is a dependency-free rewrite of the upstream Swift preparation pipeline.

### Key hashing

Both the generator and `entry/src/main/ets/core/Hash.ts` use FNV-1a 32-bit over
UTF-16 code units. Do not substitute Python's built-in `hash()` or Swift's
`Hasher`; those are not stable across processes.

## extract_phrases.py

Regenerates `entry/src/main/ets/core/Phrases.ts` from the upstream
`CoreIME/Simplifier.swift` phrase table. Only needed when updating upstream data.
