---
'tongs-browser': patch
---

Stay signed in to ComeOnOverUno when a refresh answer is lost: a refresh that got no answer (dropped connection), a 409 or a 504 is retried within COO's 30-second window, marked `lostAnswer`, so COO hands out a fresh token instead of later treating the kept one as stolen and ending the sign-in.
