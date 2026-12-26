# src/viewport

Foundry's interface kept inside the real window when the browser lays the page out wider than it.

| File                  | What it is                                                      |
| --------------------- | --------------------------------------------------------------- |
| `pageZoom.ts`         | Measuring the browser zoom from the pointer                     |
| `viewportFit.ts`      | Deciding whether the page overruns its window, and by how much  |
| `startViewportFit.ts` | Reading the numbers, narrowing `#interface`, and saying so once |

## Found with Lewis, 2026-12-13

- **The sidebar and chat were cut off on the right** in Vivaldi, in the C01 world, and in C06 the hotbar and player
  list too. A readout showed `innerWidth` 2208 inside an `outerWidth` 2048 window, and narrowing `#interface` from the
  console brought them back.

## Corrected with Lewis, 2026-12-26

- **The cure squeezed healthy pages.** At 90% zoom his interface stopped short of the right and bottom edges, in a
  window and in full screen, and 100% zoom put it right. `innerWidth` is in page pixels and `outerWidth` in screen
  pixels, so every page zoomed below 100% has the bigger `innerWidth`: 1707 in 1536 at 90%. Reproduced in Chrome and
  Vivaldi 8.3 with this folder's own code.
- **Vivaldi can lay out its own window wrongly.** After that zoom reset his toolbar ran off the right edge and its
  bottom bars were a black strip. A browser doing that to the page as well is the likely start of 13 December; what
  sets it off is not known.

## Learnings

- ⭐ **`inner > outer` proves nothing until the zoom is known.** `devicePixelRatio` cannot say, because it mixes the zoom
  with the computer's display scale. A pointer event has a place on the screen and a place on the page, and how far it
  moved on each is the zoom.
- ⚠️ **No zoom measured means hands off.** The fit therefore waits for the pointer to cross 200 px of the page.
- ⚠️ **The real room is `outer` minus the browser's side furniture** (panel strip, scroll bar). A page that overruns
  cannot say how wide that is, so the gap from the last page that fitted is kept in `localStorage`, in screen pixels.
  Until there is one, 48 px covers Vivaldi's panel strip. Full screen has no furniture and uses the whole window.
- ⚠️ **No resize event comes with the mistake**, so it is checked every two seconds as well as on resize.
- ⚠️ **The overshoot is taken to be the same both ways** (13 Dec: 2247 in a 2048 window, 1023 tall in about 930
  visible), so the height is shrunk by the same factor as the width.
- ⚠️ **`width` alone does not hold `#interface`** (13 Dec: still 2247 wide with 2048 set), so min and max width and
  height are pinned too.
- ⭐ **Only `#interface` is narrowed.** The canvas keeps the browser's width, so the map just runs under the strip.
