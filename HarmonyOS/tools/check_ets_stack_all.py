import glob

for path in glob.glob('entry/src/main/ets/**/*.ets', recursive=True):
    stack = []
    in_block_comment = False
    for number, line in enumerate(open(path, encoding='utf-8').read().splitlines(), 1):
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
                    print(path, 'extra close', ch, number)
                else:
                    open_ch, open_line = stack.pop()
                    if (open_ch, ch) not in (('{', '}'), ('(', ')'), ('[', ']')):
                        print(path, 'mismatch', open_ch, open_line, ch, number)
            i += 1
    if stack:
        print(path, 'remaining', stack[-5:])
print('done')
