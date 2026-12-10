import glob
import re

for path in glob.glob('entry/src/main/ets/**/*.ets', recursive=True):
    text = open(path, encoding='utf-8').read()
    text = re.sub(r'//.*', '', text)
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    text = re.sub(r"'(?:\\.|[^'\\])*'", "''", text)
    text = re.sub(r'"(?:\\.|[^"\\])*"', '""', text)
    text = re.sub(r'`(?:\\.|[^`\\])*`', '``', text)
    balance = {'{': 0, '(': 0, '[': 0}
    pairs = {'}': '{', ')': '(', ']': '['}
    for character in text:
        if character in balance:
            balance[character] += 1
        elif character in pairs:
            balance[pairs[character]] -= 1
    if any(value != 0 for value in balance.values()):
        print(path, balance)
print('done')
