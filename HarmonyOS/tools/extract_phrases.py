import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
source = Path(r"C:\Users\Administrator\typeduck-work\TypeDuck-Mac\CoreIME\Sources\CoreIME\Simplifier.swift")
text = source.read_text(encoding="utf-8")
body = text[text.index("private static let phrases"):]
pairs = []
for line in body.splitlines():
    line = line.strip()
    if not line.startswith('"'):
        continue
    match = re.match(r'"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"', line)
    if match:
        pairs.append((json.loads('"' + match.group(1) + '"'), json.loads('"' + match.group(2) + '"')))

out = ["/** Traditional -> Simplified phrase exceptions (upstream TypeDuck). */",
       "export const PHRASES: string[][] = ["]
for key, value in pairs:
    out.append("  [" + json.dumps(key, ensure_ascii=False) + ", " + json.dumps(value, ensure_ascii=False) + "],")
out.append("];")
target = root / "entry/src/main/ets/core/Phrases.ts"
target.write_text("\n".join(out) + "\n", encoding="utf-8")
print(f"{len(pairs)} phrases -> {target}")
