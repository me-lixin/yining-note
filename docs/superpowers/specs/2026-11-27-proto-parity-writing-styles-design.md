# Prototype parity + writing styles — Design

**Date:** 2026-11-27  
**Status:** Approved (approach 1; user waived further section gates)

## Decisions

- Scope track **C**: shell parity + writing styles this round; third-party CSS import deferred (registry stub only).
- Shell parity **A**: full checklist vs `prototypes/ui` (search, history, mobile, more-menu, doc-meta, lightbox, toast, counts, login, icons; Crepe slash/toolbar/code skin).
- Slash/toolbar **A**: keep Crepe; CSS + zh copy skin.
- Writing packs **B**: ship `default` (= prototype body) + `github`; user-menu switch; per-user `localStorage`; no per-note; no third-party import UI.

## Architecture

1. **App chrome theme** stays `themes.css` + `data-theme` (`yn-theme`).
2. **Writing style** is separate: `.note-editor[data-writing-style]` + CSS packs under `web/src/styles/writing-styles/`, preference `yn-writing-style`.
3. Shell components rebuilt/restyled to match prototype class structure and interactions.
4. `registerWritingStyle()` registry exists for future third-party packs; only `default` and `github` registered this round.

## Out of scope

- Arbitrary CSS upload/URL import
- Per-note writing style
- Replacing Crepe slash/toolbar with custom Vue components
