# Accessibility and phone audit: Dark Sky Simulator

Audited 2026-12-21 (JAY-198): all ten tabs at 1440 × 900 and at 390 × 844, in headless Edge. A script checked names, text contrast, headings,
tables, target size and overflow. The keyboard steps below were run with real key events, and screenshots were read by eye.
**Not tested:** a real screen reader, a physical phone, browser zoom to 400%, or people who use assistive technology. This isn't a claim of
WCAG conformance.

| Check | Found | Now |
| --- | --- | --- |
| Tabs and option buttons by keyboard | Every option was its own Tab stop, and arrow keys did nothing | One Tab stop per group; arrow keys, Home and End choose |
| Picking a place on the map | Mouse only (Stargaze, AI) | Focus the map, move it with the arrow keys, and press Enter to pick its center |
| Choosing a site in the Sites table | Mouse only: the row was the control | Each name is a button (also in WildSight's road table) |
| All-sky view | Drag only | Arrow keys look around; + and − zoom |
| About window | Escape did nothing, and Tab left the window | Escape closes it, Tab stays inside, and focus returns to the button |
| Build mode and Budget | Opening or closing lost the keyboard's place | Focus follows the control |
| Focus outline | Browser default, faint on the dark theme | 2 px amber outline in all three apps |
| Lighting cards in Build mode | Announced as list items, not buttons | Buttons that say whether they're pressed |
| Headings and landmarks | Levels jumped from 1 to 3; no main region | Levels 1 and 2; a main region |
| Row labels in tables | Plain cells in the spot report, the hourly forecast and Defensibility | Row headers |
| Text contrast | Two under 4.5:1: the "Go" score (3.9) and a chart label (3.6) | Both above 4.5:1 |
| **Change layer** | Orange means brighter and blue darker: 5:1 or better at full strength, still distinct in simulated red-, green- and blue-blind vision. Color was the only cue | Each named place also says it in words ("0.25 mag darker") |
| Phone: map controls | "Build mode" covered the legend, the zoom buttons covered "VIIRS", and the map credits covered "PNG" | Nothing overlaps |
| Phone: touch targets | Many buttons and sliders were 16–23 px high | At least 24 px, except links inside sentences and the brief's cost-breakdown lines |
| Phone: small text | The hourly forecast was 9 px | 11 px |

The Change layer fades toward no change, so changes under about 0.1 mag are below 3:1 against the map. That is on purpose: they are smaller
than the model's own error. The Sites tab lists every value.

Shared pieces (option buttons, card headings, focus outline, phone target size) also changed in Public Art and WildSight. Their own audits are
separate work.
