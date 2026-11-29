# Prototype parity + writing styles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make shell UI/interaction match `prototypes/ui`, and ship switchable writing-style packs (`default` + `github`) with a registry stub for future third-party styles.

**Architecture:** Keep app chrome themes (`data-theme`). Add writing styles via `.note-editor[data-writing-style]` CSS packs. Rebuild shell components to prototype structure; skin Crepe slash/toolbar/code with CSS.

**Tech Stack:** Vue 3, Pinia, Milkdown Crepe, CSS custom properties.

## Global Constraints

- Prototype is source of truth for shell chrome.
- Writing style ≠ color theme.
- No third-party CSS import UI this round.
- Keep Crepe slash/toolbar (skin only).
- Per-user writing style in `localStorage` key `yn-writing-style`.

---

### Task 1: Writing style packs + switch

**Files:**
- Create `web/src/styles/writing-styles/default.css`
- Create `web/src/styles/writing-styles/github.css`
- Create `web/src/writingStyle.ts`
- Create `web/src/writingStyles/registry.ts`
- Modify `web/src/styles/editor.css` (move body rules into default; keep Crepe token map)
- Modify `web/src/main.ts`, `AppShell.vue`, `NoteEditor.vue` / `EditorPane.vue`

- [ ] Registry + `applyWritingStyle` / `initWritingStyle`
- [ ] Move prototype body CSS into `default.css`; add `github.css`
- [ ] Wire `data-writing-style` on `.note-editor`; user menu switch

### Task 2: SearchPalette parity

**Files:** `SearchPalette.vue`, `ui.css` (shared `.pal-*` if needed)

- [ ] Markup/CSS match prototype `.pal-*`
- [ ] Keyboard ↑↓/Enter selection + highlight

### Task 3: History panel parity

**Files:** `HistoryPanel.vue`, `EditorPane.vue`, `workspace.ts`

- [ ] Day groups + 「当前」 tag
- [ ] Readonly banner when viewing version; focus mode while history open
- [ ] Restore from selected version (keep existing API)

### Task 4: Mobile shell

**Files:** `AppShell.vue`, `NoteList.vue`, `ui.css` / shell styles, `IconSprite.vue`

- [ ] Mobile list / drawer / editor bar / FAB
- [ ] Add missing icons (`menu`, `left`, `copy`)

### Task 5: Editor chrome extras

**Files:** `EditorPane.vue`, new `ImageViewer.vue`, new `Toast.vue` or toast util

- [ ] `doc-meta` line
- [ ] More menu: move / export md / history / trash + created footer
- [ ] Toast replaces `alert` for conflicts/errors
- [ ] Image lightbox

### Task 6: Login + sidebar counts + Crepe skin

**Files:** `LoginView.vue`, `AppShell.vue`, `editor.css`, `crepeZh.ts`

- [ ] Login footer + pw toggle size
- [ ] Always show all/unfiled counts
- [ ] Slash / toolbar / code-block chrome CSS

### Task 7: Visual verify

- [ ] Desktop + mobile vs prototype checklist
