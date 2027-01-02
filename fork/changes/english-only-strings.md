# English-only strings

**What differs:** Fork changes add English strings only (`t()` plus `messages.json`); a message missing from another catalog shows its English source, and `make i18n-check` reports it as a count (`FORK_ENGLISH_ONLY` in `scripts/i18n-check.mjs`) instead of failing. Every other catalog check still fails; upstream pull requests still need every catalog

**Why:** The fork's owner never needs localization, and translating each fork string by hand was busywork

**Upstream:** Fork only
