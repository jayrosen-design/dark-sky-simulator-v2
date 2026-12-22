"""Draw docs/uf/residuals.svg from the SQM rows of docs/sanity_check.md.

    python docs/uf/residuals.py

It uses only the standard library. It stops if the readings no longer give the medians printed in docs/sanity_check.md, so
the figure and that page can't disagree.
"""
import re
from pathlib import Path
from statistics import median

DOCS = Path(__file__).resolve().parents[1]
text = (DOCS / "sanity_check.md").read_text(encoding="utf-8")

rows = []
for line in text.splitlines():
    c = [x.strip() for x in line.strip("|").split("|")]
    if len(c) == 7 and c[3].split()[:1] == ["sqm"]:
        rows.append({"when": c[0], "place": (round(float(c[1]), 2), round(float(c[2]), 2)), "late": int(c[0][11:13]) < 5,
                     "obs": float(c[4]), "model": float(c[5]), "res": float(c[6])})
places = {}
for r in rows:
    places.setdefault(r["place"], []).append(r["res"])
med = median(r["res"] for r in rows)
by_place = median(median(v) for v in places.values())
most = max(places, key=lambda p: len(places[p]))
late = [r for r in rows if r["late"]]


def quoted(pattern):
    return float(re.search(pattern, text, re.S).group(1))


assert len(rows) == quoted(r"\((\d+) with an SQM reading")
assert abs(med - quoted(r"SQM readings\*\*.*?median residual \(model - observed\) ([+-][\d.]+) mag")) < 0.006
assert abs(by_place - quoted(r"one vote per place the median residual is ([+-][\d.]+) mag")) < 0.006
assert len(places) == quoted(r"\*\*Where they come from\*\*: (\d+) places")

W, H = 860, 560
L, R, T, B = 86, 700, 104, 440           # plot box
X0, X1, Y0, Y1 = 18.5, 22.25, -2.0, 3.0  # axis limits, mag/arcsec2
BLUE, INK, SOFT, GRID, AXIS = "#257de0", "#191919", "#666666", "#e7e7e7", "#c2c2c2"
assert all(X0 < r["model"] < X1 and Y0 < r["res"] < Y1 for r in rows), "a reading falls outside the axes"


def x(v):
    return L + (v - X0) / (X1 - X0) * (R - L)


def y(v):
    return B - (v - Y0) / (Y1 - Y0) * (B - T)


out = []


def label(px, py, s, size=13, fill=SOFT, anchor="start", extra=""):
    out.append(f'<text x="{px:.1f}" y="{py:.1f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}"{extra}>{s}</text>')


def rule(x1, y1, x2, y2, color, width=1, extra=""):
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{width}"{extra}/>')


label(24, 32, "How far the model is from public sky-meter readings", 19, INK, extra=' font-weight="600"')
label(24, 54, f"{len(rows)} readings at {len(places)} places, {rows[0]['when'][:4]} to {rows[-1]['when'][:4]}. None was used to fit the model. "
      "A larger magnitude is a darker sky.")
out.append(f'<circle cx="30" cy="77" r="5" fill="{BLUE}"/>')
label(42, 81.5, f"after midnight ({len(late)}); the model describes 1 to 4 am")
out.append(f'<circle cx="368" cy="77" r="4.5" fill="#fff" stroke="{BLUE}" stroke-width="2"/>')
label(380, 81.5, f"before midnight ({len(rows) - len(late)})")

for v in range(int(Y0), int(Y1) + 1):
    rule(L, y(v), R, y(v), AXIS if v == 0 else GRID)
    label(L - 10, y(v) + 4.5, f"{v:+d}" if v else "0", anchor="end")
for i in range(19, 23):
    rule(x(i), B, x(i), B + 5, AXIS)
    label(x(i), B + 21, str(i), anchor="middle")
rule(L, y(med), R, y(med), SOFT, 1.5, ' stroke-dasharray="6 4"')

# Points that would cover each other are spread sideways.
drawn = []
for r in sorted(rows, key=lambda r: (r["model"], r["res"])):
    for step in (0, 1, -1, 2, -2, 3, -3, 4, -4):
        px, py = x(r["model"]) + 5 * step, y(r["res"])
        if all((px - a) ** 2 + (py - b) ** 2 >= 100 for a, b in drawn):
            break
    drawn.append((px, py))
    tip = f"<title>{r['when']}: meter {r['obs']:.2f}, model {r['model']:.2f}, difference {r['res']:+.2f} mag/arcsec²</title>"
    out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="7" fill="#fff"/>')
    out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="5" fill="{BLUE}">{tip}</circle>' if r["late"] else
               f'<circle cx="{px:.1f}" cy="{py:.1f}" r="4.5" fill="#fff" stroke="{BLUE}" stroke-width="2">{tip}</circle>')

label(R + 10, y(med) - 3, f"median {med:+.2f}", fill=INK, extra=' font-weight="600"')
label(R + 10, y(med) + 13, f"({by_place:+.2f} with one", 12)
label(R + 10, y(med) + 28, "vote per place)", 12)
label(R + 10, y(2) + 4.5, "↑ model too dark", 12)
label(R + 10, y(-1) + 4.5, "↓ model too bright", 12)
label(x(max(r["model"] for r in rows if r["place"] == most)) + 14, y(min(places[most])) + 4.5, f"{len(places[most])} of the readings, in this column, are from one place", 12)

label((L + R) / 2, B + 46, "Modeled sky brightness overhead (mag/arcsec²)", 14, INK, "middle")
label(L, B + 46, "← brighter sky", 12)
label(R, B + 46, "darker sky →", 12, anchor="end")
mid = (T + B) / 2
label(28, mid, "Model minus meter (mag/arcsec²)", 14, INK, "middle", f' transform="rotate(-90 28 {mid:.0f})"')
label(24, H - 32, "Points that would cover each other are spread sideways. Uncalibrated planning projection, not a calibration.", 12)
label(24, H - 14, "Source: docs/sanity_check.md (Globe at Night meter readings, screened by ADR 0020).", 12)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t" '
       'font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">'
       f'<title id="t">Model minus meter for {len(rows)} public sky-meter readings: median {med:+.2f} mag/arcsec², so the model is '
       f'usually darker than the meter</title><rect width="{W}" height="{H}" fill="#fff"/>\n' + "\n".join(out) + "\n</svg>\n")
Path(__file__).with_suffix(".svg").write_text(svg, encoding="utf-8", newline="\n")
print(f"{len(rows)} readings, {len(places)} places, median {med:+.2f}, one vote per place {by_place:+.2f}")
