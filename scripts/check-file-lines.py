#!/usr/bin/env python3
"""Gagal bila ada file kode > 300 baris (standar AGENTS.md: hindari file raksasa).

Cakupan: file teks buatan manusia tracked+untracked berekstensi kode
(.ts/.tsx/.css/.sql/.js/.html). Di luar cakupan: biner (gambar/video),
bun.lock (generated), data contoh, dokumen Markdown, dan prototype.html
(prototipe HTML mandiri satu berkas, bukan kode produksi).
Pakai: python3 scripts/check-file-lines.py
"""
import pathlib
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent.parent
tracked = subprocess.check_output(
    ["git", "ls-files"], cwd=root, text=True
).splitlines()
untracked = subprocess.check_output(
    ["git", "ls-files", "--others", "--exclude-standard"], cwd=root, text=True
).splitlines()
CODE_EXT = {".ts", ".tsx", ".css", ".sql", ".js", ".html"}
SKIP = {"prototype.html"}
LIMIT = 300

bad = []
checked = 0
for rel in tracked + untracked:
    path = root / rel
    if rel in SKIP or path.suffix not in CODE_EXT or not path.is_file():
        continue
    checked += 1
    count = len(path.read_text(errors="ignore").splitlines())
    if count > LIMIT:
        bad.append((count, rel))

for count, rel in sorted(bad, reverse=True):
    print(f"{count:5d} {rel}")
print(f"checked={checked} offenders={len(bad)} limit={LIMIT}")
sys.exit(1 if bad else 0)
