#!/usr/bin/env python3
"""Generate synthetic Posyandu sample data for demo/dev.

Format meniru sumber resmi publik:
- Register bayi/balita Posyandu (Format 2): nama anak, tgl lahir, BBL,
  nama ibu, kelompok dasawisma, berat bulanan + kode N/T/O/B/BGM.
- Kohort balita: NIK diganti alias (MVP tidak menyimpan NIK), nama ibu,
  alamat/RT, kepemilikan Buku KIA, riwayat imunisasi.
- e-PPGBM/ASIK: identitas anak, tanggal pengukuran, BB/TB, status dari sumber.

Semua nama/alamat adalah fiktif. Jalankan:
    python3 scripts/generate-sample-data.py
Output: sample-data/{children,measurements,immunizations,expected-flags}.csv
        sample-data/design.json
"""
import csv
import json
import random
from datetime import date, timedelta
from pathlib import Path

rng = random.Random(42)
OUT = Path(__file__).resolve().parent.parent / "sample-data"
PERIOD_START = date(2026, 6, 1)
PERIOD_END = date(2026, 11, 30)  # "bulan berjalan" demo: November 2026
MONTHS = [date(2026, m, 15) for m in range(6, 12)]

FIRST = ["Aisyah","Bima","Citra","Damar","Eka","Fajar","Gita","Hafar","Intan","Jaka",
         "Kirana","Laras","Mahesa","Nadia","Omar","Putri","Raka","Salsabila","Taufik","Uma",
         "Vina","Wahyu","Yoga","Zahra","Arka","Bella","Candra","Dewi","Erlangga","Fitri",
         "Galih","Hana","Ilham","Jihan","Kevin","Laila","Maulana","Nayla","Rizky","Sinta",
         "Revan","Alya","Daffa","Keisha","Rafi","Nara","Elang","Aira"]
# Jenis kelamin mengikuti nama (issue #10): sebelumnya diundi acak sehingga
# nama anak laki-laki bisa tercatat "P" (avatar perempuan) dan sebaliknya.
FEMALE_FIRST = {"Aisyah","Citra","Eka","Gita","Intan","Kirana","Laras","Nadia","Putri",
                "Salsabila","Uma","Vina","Zahra","Bella","Dewi","Fitri","Hana","Jihan",
                "Laila","Nayla","Sinta","Alya","Keisha","Aira"}
LAST_INIT = ["A","B","C","D","F","H","K","M","N","P","R","S","W"]
MOTHERS = ["Sari","Rina","Dewi","Fitri","Ani","Maya","Lestari","Ratna","Diah","Wulandari",
           "Sri","Endang","Yuni","Tuti","Agus","Bambang","Joko","Hadi","Rudi","Seno"]

# Jadwal imunisasi disederhanakan mengikuti Buku KIA 2024 untuk data sintetis.
# Status di file adalah status "menurut sumber"; mesin demo tidak menurunkan
# jadwal dari umur secara klinis — due_date hanya untuk contoh missing service.
SCHEDULE = [  # (antigen, umur_bulan_jatuh_tempo)
    ("HB0", 0), ("BCG", 1), ("OPV1", 1),
    ("DPT-HB-Hib1", 2), ("RV1", 2), ("PCV1", 2),
    ("OPV2", 3), ("DPT-HB-Hib2", 3), ("RV2", 3), ("PCV2", 3),
    ("OPV3", 4), ("DPT-HB-Hib3", 4), ("RV3", 4), ("PCV3", 4), ("IPV1", 4), ("OPV4", 4),
    ("IPV2", 9), ("MR1", 9),
    ("DPT-HB-Hib Booster", 18), ("MR2", 18),
]

def add_months(d: date, months: int) -> date:
    m = d.month - 1 + months
    y = d.year + m // 12
    m = m % 12 + 1
    day = min(d.day, [31, 29 if y % 4 == 0 and (y % 100 != 0 or y % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1])
    return date(y, m, day)

def age_months(born: date, at: date) -> int:
    return (at.year - born.year) * 12 + (at.month - born.month) - (1 if at.day < born.day else 0)

children = []
for i in range(48):
    if i >= 46:  # kasus tepi: bayi baru (BAL-047: 2 penimbangan, BAL-048: 1 penimbangan)
        born = date(2026, 9, 25) if i == 46 else date(2026, 10, 20)
    else:
        born = add_months(date(2021, 12, 1), rng.randrange(0, 58))
        born += timedelta(days=rng.randrange(0, 28))
        if born > date(2026, 5, 31):
            born = date(2026, 5, 31) - timedelta(days=rng.randrange(0, 60))
    sex = rng.choice(["L", "P"])  # konsumsi RNG dipertahankan agar urutan acak lain tidak bergeser
    sex = "P" if FIRST[i] in FEMALE_FIRST else "L"
    alias = f"BAL-{i+1:03d}"
    rt = "RT 01/RW 05" if i < 24 else "RT 02/RW 05"
    children.append({
        "child_alias": alias,
        "child_name_synthetic": f"{FIRST[i]} {LAST_INIT[rng.randrange(len(LAST_INIT))]}.",
        "date_of_birth": born.isoformat(),
        "sex": sex,
        "mother_name_synthetic": rng.choice(MOTHERS),
        "rt_rw": rt,
        "dasawisma": "Melati 1" if i < 24 else "Melati 2",
        "has_kia_book": rng.choice(["YA", "YA", "YA", "TIDAK"]),
        "birth_weight_kg": round(rng.uniform(2.6, 3.6), 2),
        "posyandu_status": "ACTIVE",
    })

active = [c for c in children if age_months(date.fromisoformat(c["date_of_birth"]), PERIOD_START) >= 12]
rng.shuffle(active)
ABSENT = [c["child_alias"] for c in active[:3]]          # tidak datang Okt-Nov
NOT_UP = [c["child_alias"] for c in active[3:5]]          # hadir, berat tidak naik Okt-Nov
MARKER = active[5]["child_alias"]                          # penanda BGM dari sumber (Nov)
IMM_MISSED_CANDIDATES = [c for c in children if 10 <= age_months(date.fromisoformat(c["date_of_birth"]), PERIOD_END) <= 20
                         and c["child_alias"] not in ABSENT + NOT_UP + [MARKER]]
rng.shuffle(IMM_MISSED_CANDIDATES)
IMM_MISSED = [c["child_alias"] for c in IMM_MISSED_CANDIDATES[:2]]

measurements = []
for c in children:
    born = date.fromisoformat(c["date_of_birth"])
    weight = float(c["birth_weight_kg"])
    height = rng.uniform(47, 52)
    prev_w = None
    for idx, mdate in enumerate(MONTHS):
        if mdate < born:  # penimbangan posyandu pertama pada/after kelahiran dalam bulan itu
            continue
        months_since_birth = age_months(born, mdate)
        # naikkan berat dari bulan pertama data; bulan sebelum periode tidak dimodelkan
        inc = rng.uniform(0.15, 0.35) if months_since_birth < 12 else rng.uniform(0.10, 0.25)
        if prev_w is None:
            # titik awal dari kurva kasar median per umur (bukan klasifikasi klinis)
            def interp(age, table):
                for (a0, v0), (a1, v1) in zip(table, table[1:]):
                    if a0 <= age <= a1:
                        return v0 + (v1 - v0) * (age - a0) / max(a1 - a0, 1)
                return table[-1][1]
            wtab = [(0, 3.3), (6, 7.9), (12, 9.6), (18, 11.3), (24, 12.2), (36, 14.3), (48, 16.3), (60, 18.2)]
            htab = [(0, 49.0), (6, 67.0), (12, 76.0), (24, 87.0), (36, 96.0), (48, 103.0), (60, 110.0)]
            sex_adj = -0.2 if c["sex"] == "P" else 0.0
            weight = round(interp(months_since_birth, wtab) + sex_adj + rng.uniform(-0.8, 0.8) - (2.0 if c["child_alias"] == MARKER else 0.0), 2)
            height = round(interp(months_since_birth, htab) + rng.uniform(-1.5, 1.5), 1)
        else:
            weight = round(prev_w + inc, 2)
            height = round(height + (0.8 if months_since_birth >= 12 else 1.5), 1)
        if c["child_alias"] in ABSENT and mdate.month in (10, 11):
            prev_w = weight  # tidak dicatat; pertambahan berhenti agar flag absen murni
            continue
        if c["child_alias"] in NOT_UP and mdate.month == 10:
            weight = measurements[-1]["weight_kg"] if measurements and measurements[-1]["child_alias"] == c["child_alias"] else weight
        if c["child_alias"] in NOT_UP and mdate.month == 11:
            weight = round(prev_w - 0.1, 2)
        marker = "BGM" if (c["child_alias"] == MARKER and mdate.month == 11) else "NORMAL"
        measurements.append({
            "child_alias": c["child_alias"],
            "period": mdate.strftime("%Y-%m"),
            "measured_date": mdate.isoformat(),
            "weight_kg": weight,
            "height_cm": height,
            "source": "POSYANDU",
            "status_marker_from_source": marker,
        })
        prev_w = weight

immunizations = []
for c in children:
    born = date.fromisoformat(c["date_of_birth"])
    for antigen, due_age in SCHEDULE:
        due = add_months(born, due_age)
        if due > PERIOD_END:
            continue
        if c["child_alias"] in IMM_MISSED and antigen == "MR1":
            immunizations.append({"child_alias": c["child_alias"], "antigen": antigen, "dose_status": "MISSED",
                                  "date_given": "", "due_date": due.isoformat(), "place": ""})
            continue
        given = due + timedelta(days=rng.randrange(0, 21))
        if given > PERIOD_END:
            given = PERIOD_END - timedelta(days=rng.randrange(0, 10))
        immunizations.append({"child_alias": c["child_alias"], "antigen": antigen, "dose_status": "GIVEN",
                              "date_given": given.isoformat(), "due_date": due.isoformat(), "place": "POSYANDU"})

expected = []
for a in ABSENT: expected.append({"child_alias": a, "reason": "ABSENT_2_MONTHS"})
for a in NOT_UP: expected.append({"child_alias": a, "reason": "WEIGHT_NOT_UP_2_MONTHS"})
for a in IMM_MISSED: expected.append({"child_alias": a, "reason": "IMMUNIZATION_MISSED"})
expected.append({"child_alias": MARKER, "reason": "SOURCE_MARKER_BGM_NEEDS_MIDWIFE_REVIEW"})

OUT.mkdir(parents=True, exist_ok=True)
def write_csv(name, rows, fields):
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader(); w.writerows(rows)

write_csv("children.csv", children, list(children[0].keys()))
write_csv("measurements.csv", measurements, list(measurements[0].keys()))
write_csv("immunizations.csv", immunizations, list(immunizations[0].keys()))
write_csv("expected-flags.csv", expected, ["child_alias", "reason"])
(OUT / "design.json").write_text(json.dumps({
    "period": "2026-06..2026-11", "children": len(children),
    "measurements": len(measurements), "immunizations": len(immunizations),
    "absent_2_months": ABSENT, "weight_not_up": NOT_UP,
    "immunization_missed_mr1": IMM_MISSED, "source_marker_child": MARKER,
    "kader_by_rt": {"RT 01/RW 05": "KADER-01 (sintetis)", "RT 02/RW 05": "KADER-02 (sintetis)"},
}, indent=2), encoding="utf-8")
print(f"children={len(children)} measurements={len(measurements)} immunizations={len(immunizations)}")
print("expected:", expected)
