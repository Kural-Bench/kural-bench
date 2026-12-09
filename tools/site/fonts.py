#!/usr/bin/env python3
"""Check the site's web fonts in site/fonts/ (committed, copied through by build.py) against their sha256.

    python tools/site/fonts.py

Geist (variable, 400 to 700) sets every word, Hind Madurai (static 400, 500, 600) every Tamil letter, and JetBrains Mono
(variable) only code. All three are SIL OFL 1.1; each licence is beside its files. The woff2 files are web subsets:
Geist in a latin and a latin-ext file, JetBrains Mono latin only, Hind Madurai cut to the Tamil block. The unicode-range,
size-adjust and fallback metrics that go with them are in FONT_CSS in tools/site/build.py.
"""
import hashlib
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "site" / "fonts"
SHA256 = {
    "geist-latin.woff2": "19f9c92546aa300c312235e3125af1b81394d8db9a4bc4a425cd5b641d2d54e1",
    "geist-latin-ext.woff2": "824f485b5d26e2f2da3c2b236132ece1bc8e4e43373452950bb0e40548b4313f",
    "jetbrains-mono-latin.woff2": "18be452724bfdc236c074ca94a249a7f41a86752c7d04ab258ce9ed5651f6a7e",
    "hind-madurai-tamil-400.woff2": "00979b7634e922b20ec313c9a7493dc594b21f808434bd96b4a7f9c1cb5d628a",
    "hind-madurai-tamil-500.woff2": "25841d9c7c18a8026f5825f94cc4315c54b34441fee759a15caa02a92033ed98",
    "hind-madurai-tamil-600.woff2": "23ce4007846370a125b502cc3aad02dbb9f39ec5ce9293a3e53112391516e732",
}
LICENCES = ("OFL-Geist.txt", "OFL-JetBrainsMono.txt", "OFL-HindMadurai.txt")


def main():
    bad = []
    for name, want in SHA256.items():
        p = OUT / name
        got = hashlib.sha256(p.read_bytes()).hexdigest() if p.exists() else "missing"
        if got != want:
            bad.append(f"site/fonts/{name}: {got}")
    bad += [f"site/fonts/{n}: missing" for n in LICENCES if not (OUT / n).exists()]
    for line in bad:
        print(line)
    print("fonts ok" if not bad else "fonts differ from their recorded sha256")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
