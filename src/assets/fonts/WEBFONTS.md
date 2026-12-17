# Web fonts

The site loads two WOFF2 files, declared in `src/styles/fonts.css`. The original
TTFs in this folder are the source and are not shipped.

| File | Made from | What was changed |
| --- | --- | --- |
| `Instrument_Sans/instrument-sans.woff2` | `InstrumentSans-VariableFont_wdth,wght.ttf` | Nothing removed: every glyph, axis and feature, converted to WOFF2. |
| `Google_Sans_Flex/google-sans-flex-fallback.woff2` | `GoogleSansFlex-VariableFont_GRAD,ROND,opsz,slnt,wdth,wght.ttf` | Kept: every character Instrument Sans lacks, plus every letter, digit and space (so a letter written with a separate accent mark renders in one font). Axes `wdth`, `GRAD`, `ROND` and `slnt` fixed at their defaults (100, 0, 0, 0), because no CSS changes them; `wght` and `opsz` kept. |

Built on 2026-12-17 with `subset-font` 2.10.0 (HarfBuzz), which keeps all
OpenType features (such as `tnum` for `tabular-nums`) and hinting.

## Before rebuilding

- The `unicode-range` in `fonts.css` must list exactly the characters in the
  Google Sans Flex file. Regenerate it whenever the file changes.
- `subset-font` 2.10.0 silently drops the variation table (`gvar`) when the
  Google Sans Flex subset gets large (about 490 characters or more). Every
  weight then renders as regular. `tests/webfonts.test.mjs` fails if that
  happens.
- Compare old and new in a browser before shipping: render the same text with
  both and compare screenshots. Instrument Sans was pixel-identical; the
  Google Sans Flex symbols differed only by faint edge shading from the axis
  rounding, with identical letter widths and line breaks.
