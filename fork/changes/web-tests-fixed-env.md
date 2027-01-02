# Web tests in a fixed time zone and locale

**What differs:** `npm test` and `npm run test:perf` set TZ=UTC and the C.UTF-8 locale; the docs and `.nvmrc` name Node 24 instead of 22

**Why:** The web tests failed on a contributor's machine outside UTC or with another locale, and Node 22's ICU formats some units differently from CI's Node 24

**Upstream:** Fork only
