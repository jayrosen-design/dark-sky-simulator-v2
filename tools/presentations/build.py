"""Build a deck from a YAML file: python build.py deck.yaml (build.sh sets up the environment first).

Writes <name>.pptx and <name>-script.md, and records the app clips the deck asks for, all into out/<name>/.
Every slide needs notes and minutes, and every slide that makes a claim needs a source; the build stops without them."""
import json
import socket
import subprocess
import sys
import time
from pathlib import Path

import imageio_ffmpeg
import yaml
from lxml import etree
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR
from pptx.util import Inches, Pt

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "web"
PORT = 4187
INK, WHITE, GRAY, AMBER = (RGBColor.from_string(c) for c in ("070b16", "f5f1e6", "a79f88", "f6b44b"))
FONT = "Aptos"
WORDS_PER_MINUTE = 130

# Start with the slide, loop, no sound. python-pptx can only make a video that waits for a click.
AUTOPLAY = """<p:timing xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>
<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst><p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>
<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="withEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>
<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="6" dur="1" fill="hold"/><p:tgtEl><p:spTgt spid="{id}"/></p:tgtEl></p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>
<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>
<p:video><p:cMediaNode mute="1"><p:cTn id="7" repeatCount="indefinite" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="{id}"/></p:tgtEl></p:cMediaNode></p:video>
</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>"""


def check(deck):
    wrong = []
    for n, s in enumerate(deck["slides"], 1):
        wrong += [f"slide {n} has no {k}" for k in ("title", "notes", "minutes") if not s.get(k)]
        if any(k in s for k in ("bullets", "clip", "image")) and not s.get("source"):
            wrong.append(f"slide {n} has no source")
    total = sum(s.get("minutes", 0) for s in deck["slides"])
    if total > deck["minutes"]:
        wrong.append(f"the slides take {total:g} minutes, more than the {deck['minutes']:g} allowed")
    if wrong:
        sys.exit("Not built:\n  " + "\n  ".join(wrong))


def record(clips, out):
    """Serve the built app and record each clip. An existing film is kept: delete it to record again."""
    todo = [c for c in clips if not (out / f"{c['name']}.mp4").exists()]
    if not todo:
        return
    if not (WEB / "dist").exists():
        subprocess.run("npm run build", cwd=WEB, shell=True, check=True)
    server = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "preview", "--port", str(PORT), "--strictPort", "--host", "127.0.0.1"],
                              cwd=WEB, stdout=subprocess.DEVNULL)
    try:
        for _ in range(40):
            with socket.socket() as s:
                if s.connect_ex(("127.0.0.1", PORT)) == 0:
                    break
            time.sleep(0.25)
        for c in todo:
            spec = out / f"{c['name']}.json"
            spec.write_text(json.dumps({**c, "url": f"http://127.0.0.1:{PORT}/{c['page']}"}), encoding="utf-8")
            subprocess.run(["node", HERE / "record.mjs", spec, out / f"{c['name']}.mp4", imageio_ffmpeg.get_ffmpeg_exe()], check=True)
    finally:
        server.terminate()


def write(frame, lines, size, color, gap=0):
    frame.word_wrap = True
    for i, line in enumerate(lines):
        p = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
        p.space_before = Pt(gap if i else 0)
        r = p.add_run()
        r.text = line
        r.font.name, r.font.size, r.font.color.rgb = FONT, Pt(size), color


def box(slide, x, y, w, h, lines, size, color, gap=0):
    write(slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)).text_frame, lines, size, color, gap)


def fitted(size, x, y, w, h):
    k = min(w / size[0], h / size[1])
    return [Inches(v) for v in (x + (w - size[0] * k) / 2, y + (h - size[1] * k) / 2, size[0] * k, size[1] * k)]


def build(deck, folder, out):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    for s in deck["slides"]:
        slide = prs.slides.add_slide(prs.slide_layouts[5])   # "Title Only": a real title, so outlines and screen readers work
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = INK
        plain = not any(k in s for k in ("bullets", "clip", "image"))
        t = slide.shapes.title
        t.left, t.top, t.width, t.height = (Inches(v) for v in ((0.9, 2.3, 11.5, 1.6) if plain else (0.6, 0.35, 12.1, 0.9)))
        t.text_frame.vertical_anchor = MSO_ANCHOR.MIDDLE
        write(t.text_frame, [s["title"]], 48 if plain else 32, WHITE)
        t.text_frame.paragraphs[0].alignment = 1             # left
        if "subtitle" in s:
            box(slide, 0.9, 4.0, 11.5, 1.2, [s["subtitle"]], 24, AMBER)
        if "bullets" in s:
            box(slide, 0.6, 1.5, 5.6 if "image" in s else 12.1, 5, [f"•  {b}" for b in s["bullets"]], 24, WHITE, gap=12)
        if "image" in s:
            path = folder / s["image"]
            pic = slide.shapes.add_picture(str(path), *fitted(Image.open(path).size, 6.5, 1.4, 6.3, 5.3))
            pic._element.nvPicPr.cNvPr.set("descr", s["alt"])
        if "clip" in s:
            film = out / f"{s['clip']['name']}.mp4"
            v = slide.shapes.add_movie(str(film), *fitted((16, 9), 0.6, 1.3, 12.1, 5.5), poster_frame_image=str(film.with_suffix(".jpg")), mime_type="video/mp4")
            v._element.nvPicPr.cNvPr.set("descr", s["alt"])
            for old in slide._element.findall("{*}timing"):
                slide._element.remove(old)
            slide._element.append(etree.fromstring(AUTOPLAY.replace("{id}", str(v.shape_id))))
        if "source" in s:
            box(slide, 0.6, 6.95, 12.1, 0.4, [f"Source: {s['source']}"], 11, GRAY)
        slide.notes_slide.notes_text_frame.text = s["notes"].strip()
    prs.save(out / f"{out.name}.pptx")


def script(deck, out):
    rows, at = [f"# {deck['title']}: speaker script", ""], 0.0
    for n, s in enumerate(deck["slides"], 1):
        words, room = len(s["notes"].split()), s["minutes"] * WORDS_PER_MINUTE
        rows += [f"## {n}. {s['title']} ({int(at)}:{round(at % 1 * 60):02d}, {s['minutes']:g} min)", "", s["notes"].strip(), ""]
        if words > room:
            print(f"slide {n}: {words} words is more than {s['minutes']:g} min at {WORDS_PER_MINUTE} words a minute")
        at += s["minutes"]
    (out / f"{out.name}-script.md").write_text("\n".join(rows), encoding="utf-8")


path = Path(sys.argv[1]).resolve()
deck = yaml.safe_load(path.read_text(encoding="utf-8"))
out = HERE / "out" / path.stem
out.mkdir(parents=True, exist_ok=True)
check(deck)
record([s["clip"] for s in deck["slides"] if "clip" in s], out)
build(deck, path.parent, out)
script(deck, out)
print(out / f"{out.name}.pptx")
