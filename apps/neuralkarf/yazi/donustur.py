# Chakra Petch (SIL OFL 1.1) from the series' @fontsource package as TrueType files WPF can load: WOFF 1 is TrueType
# with zlib-packed tables. The Latin and Latin Extended halves get family names of their own, so that one can stand in
# for the other (Turkish needs both). Usage: python donustur.py <chakra-petch package folder>
import struct, sys, zlib, pathlib
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent

def names(family, style):
    full = f"{family} {style}"
    rec = {1: family, 2: style, 3: full, 4: full, 6: full.replace(" ", ""), 16: family, 17: style}
    body, rows = b"", b""
    for i, v in sorted(rec.items()):
        b = v.encode("utf-16-be")
        rows += struct.pack(">6H", 3, 1, 0x409, i, len(b), len(body)); body += b
    return struct.pack(">3H", 0, len(rec), 6 + 12 * len(rec)) + rows + body

def convert(f, family, style, target):
    d = f.read_bytes()
    assert d[:4] == b"wOFF"
    flavor, n = d[4:8], struct.unpack(">H", d[12:14])[0]
    tables = {}
    for i in range(n):
        tag, off, comp, orig, _ = struct.unpack(">4s4I", d[44 + 20 * i:64 + 20 * i])
        t = d[off:off + comp]
        tables[tag] = zlib.decompress(t) if comp < orig else t
    tables[b"name"] = names(family, style)
    tables[b"head"] = tables[b"head"][:8] + b"\0\0\0\0" + tables[b"head"][12:]
    def checksum(t):
        t += b"\0" * (-len(t) % 4)
        return sum(struct.unpack(f">{len(t) // 4}I", t)) & 0xFFFFFFFF
    p = 1
    while p * 2 <= n: p *= 2
    head = flavor + struct.pack(">4H", n, p * 16, p.bit_length() - 1, n * 16 - p * 16)
    off, rows, body, head_at = 12 + 16 * n, b"", b"", 0
    for tag in sorted(tables):
        t = tables[tag]
        if tag == b"head": head_at = off + len(body)
        rows += struct.pack(">4s3I", tag, checksum(t), off + len(body), len(t))
        body += t + b"\0" * (-len(t) % 4)
    font = bytearray(head + rows + body)
    font[head_at + 8:head_at + 12] = struct.pack(">I", (0xB1B0AFBA - checksum(bytes(font))) & 0xFFFFFFFF)
    (out / target).write_bytes(font)
    print(target, len(font))

for w, style in ((600, "SemiBold"), (700, "Bold")):
    convert(src / f"files/chakra-petch-latin-{w}-normal.woff", "Karf Petch", style, f"karf-petch-{w}.ttf")
    convert(src / f"files/chakra-petch-latin-ext-{w}-normal.woff", "Karf Petch Ek", style, f"karf-petch-ek-{w}.ttf")
(out / "OFL.txt").write_bytes((src / "LICENSE").read_bytes())
