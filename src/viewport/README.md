# src/viewport

Foundry's interface kept inside the real window when the browser says the page is wider than it.

| File                  | What it is                                                          |
| --------------------- | ------------------------------------------------------------------- |
| `viewportFit.ts`      | Deciding from the browser's numbers whether, and how far, to narrow |
| `startViewportFit.ts` | Reading those numbers, narrowing `#interface`, and saying so once   |

## Found with Lewis, 2026-12-13

- **The sidebar and chat were cut off on the right**, under Vivaldi's panel strip, in the C01 world. A readout
  showed `innerWidth` 2208 inside an `outerWidth` 2048 window, in full screen too and after a reload. Every Foundry
  element fitted the width it was given; the browser's width was wrong.

## Learnings

- ⭐ **`inner > outer` is proof.** A page cannot be wider than its window, so nothing else triggers this.
- ⚠️ **The real room is `outer` minus the browser's side furniture** (panel strip, scroll bar). A broken reading
  cannot say how wide that is, so the gap from the last healthy reading is kept in `localStorage`. Until there is
  one, 48 px covers Vivaldi's panel strip. Full screen has no furniture and uses the whole window.
- ⚠️ **No resize event comes with the mistake**, so it is checked every two seconds as well as on resize.
- ⚠️ **The overshoot is the same both ways** (13 Dec: 2247 in a 2048 window, 1023 tall in about 930 visible), and in
  C06 it hid the whole sidebar, hotbar and player list. The height is shrunk by the same factor as the width.
- ⚠️ **Foundry gives `#interface` a minimum width** that beats `width` alone (13 Dec: still 2247 wide with 2048 set), so
  min and max width and height are pinned too.
- ⭐ **Only `#interface` is narrowed.** The canvas keeps the browser's width, so the map just runs under the strip.
