import re

path = 'entry/src/main/ets/pages/Index.ets'
text = open(path, encoding='utf-8').read()
lines = text.splitlines()
stack = []
in_block_comment = False
for number, line in enumerate(lines, 1):
    i = 0
    in_string = None
    while i < len(line):
        ch = line[i]
        nxt = line[i + 1] if i + 1 < len(line) else ''
        if in_block_comment:
            if ch == '*' and nxt == '/':
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_string is not None:
            if ch == '\\':
                i += 2
                continue
            if ch == in_string:
                in_string = None
            i += 1
            continue
        if ch == '/' and nxt == '/':
            break
        if ch == '/' and nxt == '*':
            in_block_comment = True
            i += 2
            continue
        if ch in ('"', "'", '`'):
            in_string = ch
            i += 1
            continue
        if ch in '{([':
            stack.append((ch, number))
        elif ch in '})]':
            if not stack:
                print('extra close', ch, number)
            else:
                open_ch, open_line = stack.pop()
                if (open_ch, ch) not in (('{', '}'), ('(', ')'), ('[', ']')):
                    print('mismatch', open_ch, open_line, ch, number)
        i += 1
print('remaining', stack[-10:])
