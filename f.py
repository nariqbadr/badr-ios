import sys, re
xml = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
mode = sys.argv[2]
nodes = re.findall(r'<node [^>]*>', xml)
def bb(n):
    m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n); return tuple(map(int, m.groups())) if m else (0, 0, 0, 0)
def tx(n):
    m = re.search(r' text="([^"]*)"', n); t = m.group(1) if m else ''
    m = re.search(r' content-desc="([^"]*)"', n); return t or (m.group(1) if m else '')
if mode == 'text':
    t, y0, y1 = sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
    for n in nodes:
        if tx(n) == t:
            x0, a, x1, c = bb(n); cy = (a + c) // 2
            if y0 <= cy <= y1: print((x0 + x1) // 2, cy, x0, x1); break
elif mode == 'has':
    print('yes' if any(tx(n) == sys.argv[3] for n in nodes) else 'no')
elif mode == 'after':
    t = sys.argv[3]; hy = None
    for n in nodes:
        if hy is None and tx(n) == t: hy = bb(n)[3]; continue
        if hy is not None and 'clickable="true"' in n:
            x0, a, x1, c = bb(n)
            if a > hy and 70 <= x1 - x0 <= 125 and 70 <= c - a <= 125: print((x0 + x1) // 2, (a + c) // 2); break
