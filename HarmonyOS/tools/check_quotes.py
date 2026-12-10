import glob

for path in glob.glob('entry/src/main/ets/**/*.ets', recursive=True):
    for number, line in enumerate(open(path, encoding='utf-8').read().splitlines(), 1):
        count = 0
        index = 0
        while index < len(line):
            if line[index] == '\\':
                index += 2
                continue
            if line[index] == "'":
                count += 1
            index += 1
        if count % 2 == 1:
            print(path, number, line)
print('done')
