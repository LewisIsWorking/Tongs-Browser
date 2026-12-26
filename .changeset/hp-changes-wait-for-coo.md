---
'tongs-browser': patch
---

HP and Stamina changes now wait in the active GM's browser when ComeOnOverUno cannot record them, and are sent again in order with the same change id until COO records them. They survive a page reload; a change COO refuses with 400 is removed with a warning naming it.
