#!/usr/bin/env python3
"""
Build TypeDuck HarmonyOS lexicon database.

The upstream TypeDuck macOS project prepares an SQLite database from the same
plain-text resources.  This script is a dependency-free re-implementation of
that preparation pipeline.  It intentionally uses TypeDuck Harmony's own
stable 32-bit hash instead of Swift's randomised Hasher so that database keys
are reproducible across platforms and processes.

Usage:
    python tools/build_database.py [--output entry/src/main/resources/rawfile/imedb.sqlite3]

Resources are read from tools/data/.
"""

from __future__ import annotations

import argparse
import csv
import os
import sqlite3
import sys
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "tools" / "data"
if not DATA.is_dir():
    # When this project sits inside the TypeDuck-Mac repository, reuse the
    # upstream Preparing resources instead of duplicating them.
    DATA = ROOT.parent / "Preparing" / "Sources" / "Preparing" / "Resources"
DEFAULT_OUT = ROOT / "entry" / "src" / "main" / "resources" / "rawfile" / "imedb.sqlite3"

# Same constants as entry/src/main/ets/core/Hash.ets
FNV_OFFSET = 0x811C9DC5
FNV_PRIME = 0x01000193
MASK32 = 0xFFFFFFFF


def stable_code(text: str) -> int:
    """FNV-1a over UTF-16 code units (identical to the ArkTS implementation).

    All keys used by the engine are ASCII, but using UTF-16 code units keeps
    the implementation simple and unambiguous.
    """
    h = FNV_OFFSET
    for ch in text:
        code = ord(ch)
        # Match JS / ArkTS charCodeAt for non-BMP characters as well.
        if code > 0xFFFF:
            code -= 0x10000
            units = (0xD800 + (code >> 10), 0xDC00 + (code & 0x3FF))
        else:
            units = (code,)
        for unit in units:
            h ^= unit
            h = (h * FNV_PRIME) & MASK32
    return h


# ---------------------------------------------------------------------------
# Reading helpers
# ---------------------------------------------------------------------------


def read_lines(name: str) -> list[str]:
    path = DATA / name
    with path.open("r", encoding="utf-8", errors="replace") as f:
        return f.read().splitlines()


def normalize_field(text: str) -> str:
    # Mirrors DataHandler.csv2tsv(): TypeDuck uses the typographic apostrophe.
    return text.replace("'", "’").strip()


def is_tone(ch: str) -> bool:
    return "1" <= ch <= "6"


def is_separator(ch: str) -> bool:
    return ch == "'"


def strip_tones(text: str) -> str:
    return "".join(ch for ch in text if not is_tone(ch))


def strip_spaces_tones_separators(text: str) -> str:
    return "".join(ch for ch in text if ch not in " '123456")


def initials(text: str) -> str:
    return "".join(part[0] for part in text.split(" ") if part and part[0].isascii() and part[0].isalpha())


def ping_text(text: str) -> str:
    return "".join(ch for ch in text if ch.isascii() and ch.isalpha())


def parse_lexicon() -> list[dict[str, str]]:
    path = DATA / "data.csv"
    with path.open("r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        keys = {name.strip().lower(): index for index, name in enumerate(header)}
        required = ["honzi", "jyutping", "freq"]
        for name in required:
            if name not in keys:
                raise RuntimeError(f"data.csv missing column {name!r}")

        def value(row: list[str], name: str, fallback: str = "X") -> str:
            index = keys.get(name)
            if index is None or index >= len(row):
                return fallback
            item = row[index]
            return normalize_field(item) if item else fallback

        entries: OrderedDict[tuple[str, str], dict[str, str]] = OrderedDict()
        for row in reader:
            if not row:
                continue
            word = value(row, "honzi", "")
            jyutping = value(row, "jyutping", "")
            if not word or not jyutping:
                continue
            # data.csv should always have 19 fields, but be forgiving.
            item = {
                "word": word,
                "romanization": jyutping,
                "frequency": value(row, "freq", "0"),
                "altfrequency": value(row, "freq2", "0"),
                "pronunciationorder": value(row, "pronorder", "1"),
                "sandhi": value(row, "sandhi", "0"),
                "literarycolloquial": value(row, "litcolreading", ""),
                "partofspeech": value(row, "pos", ""),
                "register": value(row, "register", ""),
                "label": value(row, "label", ""),
                "normalized": value(row, "normalizedform", ""),
                "written": value(row, "writtenform", ""),
                "vernacular": value(row, "vernacularform", ""),
                "collocation": value(row, "collocation", ""),
                "english": value(row, "english", ""),
                "urdu": value(row, "urd", ""),
                "nepali": value(row, "nep", ""),
                "hindi": value(row, "hin", ""),
                "indonesian": value(row, "ind", ""),
            }
            entries.setdefault((word, jyutping), item)

    def frequency(entry: dict[str, str]) -> int:
        try:
            return int(entry["frequency"].split(".")[0])
        except ValueError:
            return 0

    return sorted(entries.values(), key=frequency, reverse=True)


def parse_map(name: str) -> dict[str, list[str]]:
    """word -> codes, preserving source order and de-duplicating."""
    mapping: dict[str, list[str]] = {}
    for line in read_lines(name):
        parts = line.split("\t")
        if len(parts) != 2:
            continue
        word, code = parts[0].strip(), parts[1].strip()
        if not word or not code:
            continue
        bucket = mapping.setdefault(word, [])
        if code not in bucket:
            bucket.append(code)
    return mapping


# ---------------------------------------------------------------------------
# Database builder
# ---------------------------------------------------------------------------


def build(output: Path) -> None:
    if output.exists():
        output.unlink()
    output.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(output))
    db.execute("PRAGMA journal_mode = OFF")
    db.execute("PRAGMA synchronous = OFF")
    db.execute("PRAGMA page_size = 4096")

    lexicon = parse_lexicon()
    print(f"lexicon entries: {len(lexicon)}")

    db.execute(
        """
        CREATE TABLE lexicontable(
            word TEXT NOT NULL,
            romanization TEXT NOT NULL,
            shortcut INTEGER NOT NULL,
            ping INTEGER NOT NULL,
            frequency INTEGER NOT NULL,
            altfrequency INTEGER NOT NULL,
            pronunciationorder INTEGER NOT NULL,
            sandhi INTEGER NOT NULL,
            literarycolloquial TEXT NOT NULL,
            partofspeech TEXT NOT NULL,
            register TEXT NOT NULL,
            label TEXT NOT NULL,
            normalized TEXT NOT NULL,
            written TEXT NOT NULL,
            vernacular TEXT NOT NULL,
            collocation TEXT NOT NULL,
            english TEXT NOT NULL,
            urdu TEXT NOT NULL,
            nepali TEXT NOT NULL,
            hindi TEXT NOT NULL,
            indonesian TEXT NOT NULL
        )
        """
    )

    def int_field(value: str, fallback: int = 0) -> int:
        try:
            return int(str(value).split(".")[0])
        except (TypeError, ValueError):
            return fallback

    rows = []
    for item in lexicon:
        romanization = item["romanization"]
        rows.append(
            (
                item["word"],
                romanization,
                stable_code(initials(romanization)),
                stable_code(ping_text(romanization)),
                int_field(item["frequency"]),
                int_field(item["altfrequency"]),
                int_field(item["pronunciationorder"], 1),
                1 if int_field(item["sandhi"]) == 1 else 0,
                item["literarycolloquial"],
                item["partofspeech"],
                item["register"],
                item["label"],
                item["normalized"],
                item["written"],
                item["vernacular"],
                item["collocation"],
                item["english"],
                item["urdu"],
                item["nepali"],
                item["hindi"],
                item["indonesian"],
            )
        )
    db.executemany(
        "INSERT INTO lexicontable VALUES (" + ",".join(["?"] * 21) + ")",
        rows,
    )

    # ------------------------------------------------------------------
    # Cangjie / Quick (single characters, exactly like upstream)
    # ------------------------------------------------------------------
    cangjie5 = parse_map("cangjie5.txt")
    cangjie3 = parse_map("cangjie3.txt")
    single_chars = []
    seen: set[str] = set()
    for item in lexicon:
        word = item["word"]
        if len(word) == 1 and word not in seen:
            seen.add(word)
            single_chars.append(word)

    db.execute(
        "CREATE TABLE cangjietable(word TEXT NOT NULL, cangjie5 TEXT NOT NULL, cj5complex INTEGER NOT NULL, cj5code INTEGER NOT NULL, cangjie3 TEXT NOT NULL, cj3complex INTEGER NOT NULL, cj3code INTEGER NOT NULL)"
    )
    cangjie_rows = []
    for word in single_chars:
        five = cangjie5.get(word, [])
        three = cangjie3.get(word, [])
        if not five and not three:
            continue
        for index in range(max(len(five), len(three))):
            c5 = five[index] if index < len(five) else "X"
            c3 = three[index] if index < len(three) else "X"
            cangjie_rows.append(
                (word, c5, len(c5), stable_code(c5), c3, len(c3), stable_code(c3))
            )
    db.executemany(
        "INSERT INTO cangjietable VALUES (?,?,?,?,?,?,?)", cangjie_rows
    )
    print(f"cangjie rows: {len(cangjie_rows)}")

    db.execute(
        "CREATE TABLE quicktable(word TEXT NOT NULL, quick5 TEXT NOT NULL, q5complex INTEGER NOT NULL, q5code INTEGER NOT NULL, quick3 TEXT NOT NULL, q3complex INTEGER NOT NULL, q3code INTEGER NOT NULL)"
    )

    def quick_code(code: str) -> str:
        return code[0] + code[-1] if len(code) > 2 else code

    word_order = []
    seen_words: set[str] = set()
    for item in lexicon:
        word = item["word"]
        if word not in seen_words:
            seen_words.add(word)
            word_order.append(word)

    quick_rows = []
    for word in word_order:
        if len(word) == 1:
            five = cangjie5.get(word, [])
            three = cangjie3.get(word, [])
            if not five and not three:
                continue
            for index in range(max(len(five), len(three))):
                c5 = five[index] if index < len(five) else "X"
                c3 = three[index] if index < len(three) else "X"
                q5 = quick_code(c5)
                q3 = quick_code(c3)
                quick_rows.append(
                    (word, q5, len(q5), stable_code(q5), q3, len(q3), stable_code(q3))
                )
        else:
            q5_parts = []
            q3_parts = []
            for character in word:
                five = cangjie5.get(character)
                three = cangjie3.get(character)
                q5_parts.append(quick_code(five[0]) if five else "X")
                q3_parts.append(quick_code(three[0]) if three else "X")
            q5 = "".join(q5_parts)
            q3 = "".join(q3_parts)
            quick_rows.append(
                (word, q5, len(q5), stable_code(q5), q3, len(q3), stable_code(q3))
            )
    db.executemany("INSERT INTO quicktable VALUES (?,?,?,?,?,?,?)", quick_rows)
    print(f"quick rows: {len(quick_rows)}")

    # ------------------------------------------------------------------
    # Stroke
    # ------------------------------------------------------------------
    stroke = parse_map("stroke.txt")
    db.execute(
        "CREATE TABLE stroketable(word TEXT NOT NULL, stroke TEXT NOT NULL, complex INTEGER NOT NULL, code INTEGER NOT NULL)"
    )
    stroke_rows = []
    for word in single_chars:
        for code in stroke.get(word, []):
            stroke_rows.append((word, code, len(code), stable_code(code)))
    db.executemany("INSERT INTO stroketable VALUES (?,?,?,?)", stroke_rows)
    print(f"stroke rows: {len(stroke_rows)}")

    # ------------------------------------------------------------------
    # Traditional -> Simplified
    # ------------------------------------------------------------------
    db.execute(
        "CREATE TABLE t2stable(traditional INTEGER NOT NULL PRIMARY KEY, simplified TEXT NOT NULL)"
    )
    t2s_rows = []
    for line in read_lines("t2s.txt"):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [part.strip() for part in line.split("\t")]
        if len(parts) != 2 or len(parts[0]) != 1 or len(parts[1]) != 1:
            continue
        if parts[0] == parts[1]:
            continue
        t2s_rows.append((ord(parts[0]), parts[1]))
    # Stable, deterministic order; INSERT OR IGNORE keeps the first entry.
    t2s_rows.sort(key=lambda pair: pair[0])
    db.executemany("INSERT OR IGNORE INTO t2stable VALUES (?,?)", t2s_rows)
    print(f"t2s rows: {len(t2s_rows)}")

    # ------------------------------------------------------------------
    # Structure (LoengFan reverse lookup)
    # ------------------------------------------------------------------
    db.execute(
        "CREATE TABLE structuretable(word TEXT NOT NULL, romanization TEXT NOT NULL, ping INTEGER NOT NULL)"
    )
    structure_rows = []
    for line in read_lines("structure.txt"):
        parts = line.split("\t")
        if len(parts) != 3:
            continue
        word, romanization = parts[0].strip(), parts[1].strip()
        if not word or not romanization:
            continue
        structure_rows.append(
            (word, romanization, stable_code(strip_spaces_tones_separators(romanization)))
        )
    db.executemany("INSERT INTO structuretable VALUES (?,?,?)", structure_rows)
    print(f"structure rows: {len(structure_rows)}")

    # ------------------------------------------------------------------
    # Pinyin (reverse lookup)
    # ------------------------------------------------------------------
    db.execute(
        "CREATE TABLE pinyintable(word TEXT NOT NULL, pinyin TEXT NOT NULL, shortcut INTEGER NOT NULL, ping INTEGER NOT NULL)"
    )
    pinyin_rows = []
    seen_pinyin: set[tuple[str, str]] = set()
    for line in read_lines("pinyin.txt"):
        parts = line.split("\t")
        if len(parts) != 2:
            continue
        word, pinyin = parts[0].strip(), parts[1].strip()
        if not word or not pinyin:
            continue
        if (word, pinyin) in seen_pinyin:
            continue
        seen_pinyin.add((word, pinyin))
        pinyin_rows.append(
            (
                word,
                pinyin,
                stable_code(initials(pinyin)),
                stable_code(pinyin.replace(" ", "")),
            )
        )
    db.executemany("INSERT INTO pinyintable VALUES (?,?,?,?)", pinyin_rows)
    print(f"pinyin rows: {len(pinyin_rows)}")

    # ------------------------------------------------------------------
    # Symbols / Emoji
    # ------------------------------------------------------------------
    db.execute(
        "CREATE TABLE symboltable(category INTEGER NOT NULL, codepoint TEXT NOT NULL, cantonese TEXT NOT NULL, romanization TEXT NOT NULL, shortcut INTEGER NOT NULL, ping INTEGER NOT NULL)"
    )
    symbol_rows = []
    for line in read_lines("symbol.txt"):
        parts = line.split("\t")
        if len(parts) != 4:
            continue
        category, codepoint, cantonese, romanization = [p.strip() for p in parts]
        if not codepoint or not romanization:
            continue
        try:
            category_value = int(category)
        except ValueError:
            continue
        symbol_rows.append(
            (
                category_value,
                codepoint,
                cantonese,
                romanization,
                stable_code(initials(romanization)),
                stable_code(ping_text(romanization)),
            )
        )
    db.executemany("INSERT INTO symboltable VALUES (?,?,?,?,?,?)", symbol_rows)
    print(f"symbol rows: {len(symbol_rows)}")

    db.execute("CREATE TABLE emojiskinmapping(source TEXT NOT NULL, target TEXT NOT NULL)")
    skin_rows = []
    for line in read_lines("skin-tone-mapping.txt"):
        parts = line.split("\t")
        if len(parts) != 2:
            continue
        source, target = parts[0].strip(), parts[1].strip()
        if source and target:
            skin_rows.append((source, target))
    db.executemany("INSERT INTO emojiskinmapping VALUES (?,?)", skin_rows)
    print(f"skin rows: {len(skin_rows)}")

    # ------------------------------------------------------------------
    # Syllables
    # ------------------------------------------------------------------
    db.execute(
        "CREATE TABLE syllabletable(code INTEGER NOT NULL PRIMARY KEY, tenkey INTEGER NOT NULL, token TEXT NOT NULL, origin TEXT NOT NULL)"
    )
    syllable_rows = []
    seen_syllable: set[int] = set()
    for line in read_lines("syllable.txt"):
        parts = line.split("\t")
        if len(parts) != 2:
            continue
        token, origin = parts[0].strip(), parts[1].strip()
        if not token or not origin:
            continue
        code = stable_code(token)
        if code in seen_syllable:
            continue
        seen_syllable.add(code)
        syllable_rows.append((code, 0, token, origin))
    db.executemany("INSERT INTO syllabletable VALUES (?,?,?,?)", syllable_rows)
    print(f"syllable rows: {len(syllable_rows)}")

    db.execute(
        "CREATE TABLE pinyinsyllabletable(code INTEGER NOT NULL PRIMARY KEY, syllable TEXT NOT NULL)"
    )
    pinyin_syllable_rows = []
    seen_ps: set[int] = set()
    for line in read_lines("pinyin-syllable.txt"):
        syllable = line.strip()
        if not syllable:
            continue
        code = stable_code(syllable)
        if code in seen_ps:
            continue
        seen_ps.add(code)
        pinyin_syllable_rows.append((code, syllable))
    db.executemany("INSERT INTO pinyinsyllabletable VALUES (?,?)", pinyin_syllable_rows)
    print(f"pinyin syllable rows: {len(pinyin_syllable_rows)}")

    # ------------------------------------------------------------------
    # Indexes
    # ------------------------------------------------------------------
    index_sql = [
        "CREATE INDEX lexiconpingindex ON lexicontable(ping)",
        "CREATE INDEX lexiconshortcutindex ON lexicontable(shortcut)",
        "CREATE INDEX lexiconwordindex ON lexicontable(word)",
        "CREATE INDEX lexiconromanizationindex ON lexicontable(romanization)",
        "CREATE INDEX cangjiecangjie5index ON cangjietable(cangjie5)",
        "CREATE INDEX cangjiecj5codeindex ON cangjietable(cj5code)",
        "CREATE INDEX cangjiecangjie3index ON cangjietable(cangjie3)",
        "CREATE INDEX cangjiecj3codeindex ON cangjietable(cj3code)",
        "CREATE INDEX quickquick5index ON quicktable(quick5)",
        "CREATE INDEX quickq5codeindex ON quicktable(q5code)",
        "CREATE INDEX quickquick3index ON quicktable(quick3)",
        "CREATE INDEX quickq3codeindex ON quicktable(q3code)",
        "CREATE INDEX strokestrokeindex ON stroketable(stroke)",
        "CREATE INDEX strokecodeindex ON stroketable(code)",
        "CREATE INDEX structurepingindex ON structuretable(ping)",
        "CREATE INDEX pinyinshortcutindex ON pinyintable(shortcut)",
        "CREATE INDEX pinyinpingindex ON pinyintable(ping)",
        "CREATE INDEX symbolshortcutindex ON symboltable(shortcut)",
        "CREATE INDEX symbolpingindex ON symboltable(ping)",
        "CREATE INDEX emojiskinmappingindex ON emojiskinmapping(source)",
    ]
    for sql in index_sql:
        db.execute(sql)

    db.commit()
    db.execute("VACUUM")
    db.close()

    size = output.stat().st_size
    print(f"wrote {output} ({size / 1024 / 1024:.1f} MiB)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    try:
        build(args.output)
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}", file=sys.stderr)
        raise
