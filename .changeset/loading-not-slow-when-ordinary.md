---
'tongs-browser': patch
---

The loading screen no longer says "taking longer than usual" on ordinary loads. It compared each stage with the middle of the recent ones, which half of all stages pass. It now waits until a stage is well past the slowest recent load, and shows only the percentage until then.
