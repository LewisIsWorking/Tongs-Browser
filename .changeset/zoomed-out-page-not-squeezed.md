---
'tongs-browser': patch
---

Foundry's interface fills the window again when the browser is zoomed below 100%. The sidebar safeguard mistook any zoomed-out page for one wider than its window and left an empty strip down the right and along the bottom. It now measures the zoom from the pointer first, and only steps in when the page really overruns the window.
