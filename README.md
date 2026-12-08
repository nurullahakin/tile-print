# Tile Print

Turn an image into a tiled, print-ready PDF at an exact physical size. Everything runs in your browser; images are never uploaded.

## Run

```sh
npm install
npm run dev     # local dev server
npm run build   # production build in dist/
npm test        # layout tests
```

## Deploy (GitHub Pages)

`.github/workflows/pages.yml` tests, builds and deploys on every push to `main`. One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. The site is then served at `https://<user>.github.io/<repo>/`. Asset paths are relative (`base: './'` in `vite.config.js`), so any repo name or a custom domain works without changes.

## Use

1. **Image** — choose, drag-and-drop, or paste (Ctrl+V) any image the browser can decode. Transparency is preserved.
2. **Finished size** — set either **Width × height** or **Page count**.
   - *Width × height* — the assembled size in m, in, cm or mm, with no upper limit. Width and height start unlinked (a new image is sized to its own proportions once); click the link button to keep them locked to the image's aspect ratio while editing.
   - *Page count* — pages across × down; the image is made as large as fits, keeping its proportions. The swap button flips the two counts.

   The **Resolution** readout shows the effective print resolution (hover it for the pixels needed: 72 ppi is the floor for prints viewed from 2 m+, 150 ppi is sharp at arm's length, 300 ppi is photo quality).
3. **Paper** — A4 or A3, portrait, landscape, or **Auto** (whichever needs fewer pages; with Page count, whichever gives the bigger print). **Margins** have their own mm/cm switch, independent of the finished-size unit. The printer margin is left blank on all four edges; overlap repeats a strip of image between neighbouring pages for gluing or taping.
4. **Output**
   - *Start from* / *Page order* — the corner the first page comes from, and whether pages run along rows or down columns first. Applies to the PDF and the Pages preview.
   - *Page labels* — `R2 C3` and `5 / 12` in the bottom margin (printed over the content on a white patch if the margin is under 4 mm).
   - *Cut & overlap marks* — corner marks around the image area, plus dashed ticks where the overlap with each neighbour begins (needs a margin of at least 2 mm).
   - *Assembly guide page* — a first page showing the whole layout with every tile labelled and skipped tiles greyed out.
   - *Skip transparent pages* — tiles with no visible pixels (alpha ≤ 8/255) are left out automatically.
   - *Smaller file (JPEG)* — uses JPEG for fully opaque tiles; tiles with any transparency stay lossless PNG.

The **Overview** preview shows the whole image with page boundaries, shaded overlap strips and the image outline (dashed). Click any page, in either the Overview or the Pages view, to exclude it from the PDF. Exclusions survive setting changes as long as the grid's rows × columns stay the same.

Print the PDF at **actual size / 100%**, not “fit to page”, and make sure the margin is at least your printer's unprintable border.

## Notes

- Each PDF page embeds only its own crop of the image, so pages print quickly and huge images don't need to fit in a single canvas.
- Very large page counts are limited by browser memory, since the PDF is assembled in memory.

## Screenshot

![Tile Print: settings on the left, page-layout preview on the right](docs/screenshot.png)
