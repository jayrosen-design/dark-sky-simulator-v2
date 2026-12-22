# Decks with app clips

One command records the app, builds the PowerPoint file and writes the speaker script:

```bash
bash tools/presentations/build.sh                       # the sample, sample.yaml
bash tools/presentations/build.sh path/to/deck.yaml     # another deck
```

Run it in Git Bash on Windows, with Node 22 or later and Edge or Chrome. The first run makes its own Python environment (`.venv`, from
`requirements.txt`; ffmpeg comes with it) and takes about a minute. Everything lands in `out/<deck name>/`, which git ignores.

| File | What it does |
| --- | --- |
| `sample.yaml` | The deck: titles, text, clips, notes, sources and minutes. Copy it to start a talk |
| `build.py` | Checks the deck, serves the built app (`web/dist`), records missing clips, writes the `.pptx` and the `-script.md` |
| `record.mjs` | Drives a hidden browser through a clip's steps, one picture per 1/30 s, and has ffmpeg make a 1080p film of them |
| `tour.json`, `public-art-tour.json` | A film of each app, and shorter cuts of it. See below |

**A slide** has a `title`, `notes` and `minutes`, plus any of `subtitle`, `bullets`, `image` or `clip`. The build stops if notes, minutes or a
source is missing, or if the slides run longer than the talk's `minutes`. It warns when the notes are too long to say in the time.

**A clip** has a `name`, a `page` of the app, steps to run `before` recording, and the `steps` to film:
`wait: 2000` (milliseconds), `click: Change` (the first visible button whose text starts with this),
`slide: {label: Intensity reduction, to: 50, ms: 2000}` and `drag: {from: [900, 400], to: [700, 350], ms: 2000}` (pixels of a 1280 × 720 page).
`../browser.mjs` lists the others. Clips start with the slide, loop and are silent.

- A recorded clip is reused. **Delete `out/<deck>/<clip>.mp4` to record it again**, for example after the app changes.
- The film shows `web/dist`. Run `npm run build` in `web/` first if the app has changed.
- Clips need the internet for the base map.
- The recorder stops the page's clock between pictures, so films are smooth at 30 frames a second but take longer to make than to watch.
  A picture took 0.2 to 1.4 seconds here, nearly all of it waiting, so six scenes are filmed at once (`AT_ONCE=9` for more; each needs its own
  browser and about 0.8 GB of memory). Watch each clip once before the talk.
- Figures typed into a deck don't update themselves. Check them against the app before each talk.

## The films

Each is a list of `scenes`, filmed like clips. A scene can also have a `caption` (small `tag`, then a line of text; `*words*` take the
`accent` color, amber unless the file sets one) or a full-screen `card`. Scenes fade into each other. `in: ["short"]` also puts a scene in a shorter cut
of that name.

```bash
FF=$(ls tools/presentations/.venv/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg*)   # lib/python3.12 instead of Lib on a Mac
node tools/presentations/record.mjs tools/presentations/tour.json tour.mp4 "$FF"         # also writes tour-short.mp4 and tour-home.mp4
FPS=1 node tools/presentations/record.mjs tools/presentations/tour.json draft.mp4 "$FF"  # one picture a second, to check the scenes
node tools/presentations/record.mjs tools/presentations/tour.json rings.mp4 "$FF" rings  # one scene
```

Captions quote figures. Check them against the app after the data or the model changes.

The homepage plays the two `home` cuts. To replace one: `"$FF" -i tour-home.mp4 -an -vf scale=1280:-2 -crf 26 -preset slow -movflags +faststart
web/public/home/darksky.mp4`, then set its length on the button in `web/index.html`.

The AI Days 2026 deck was built with larger, one-off scripts and then edited by hand; this doesn't rebuild it.
