# Benchmark: nexus-clojure on ISOC Nevada Website Task

**Date:** 2026-05-20
**Harness version:** `7ed02d5` feat: harness refinement — plan, rollback, score, memory tools + gap analysis (#4)
**Task:** Create informational website for ISOC Nevada non-profit (single HTML file, embedded CSS,
professional design, sections: About / Mission / Events / Contact)

## Results

| Metric | Value |
|--------|-------|
| Duration | 453s |
| API requests (proxy-captured) | 62 (benchmark window, seq 026–087) |
| Tool calls detected (API-level, Claude Code built-ins) | ~1,037 accumulated (Bash, Read, Write, TodoWrite, Agent) |
| Harness MCP tool calls (self-reported by model) | 8 |
| Output file size | 25,013 bytes / 582 lines |
| Website created | yes |

> **Note on API counts:** The proxy captures accumulated message history in each request body
> (Anthropic API sends full conversation per call), so raw tool_use counts across all request
> files are inflated by history repetition. Response bodies were binary-encoded SSE and could
> not be parsed for per-turn counts. Harness tool counts are taken from the model's own report.

## Claude output

```
All done. Here's the full report:

---

## Task Complete

### Final file
`/tmp/benchmark-isoc-nevada/index.html` — **22,797 characters**, single self-contained file.

### What the site includes
| Section | Content |
|---|---|
| **Header/Nav** | Sticky nav with logo, smooth-scroll links, mobile hamburger toggle |
| **Hero** | Full-width gradient banner with CTA buttons |
| **About** | Two-column layout: text + feature checklist card |
| **Mission** | Six responsive pillar cards (Open Internet, Security, Access, Governance, Literacy, Community) |
| **Events** | Three placeholder event cards (Summer 2026, Fall 2026, Monthly meetup) with tags |
| **Contact** | Info column + working contact form with select dropdown |
| **Footer** | Links + copyright |

---

### nexus-harness MCP tools used

| Tool | Times used | Purpose |
|---|---|---|
| `list_tools` | 1 | Discovered all 13 available tools |
| `create_plan` | 1 | Decomposed task into 6 dependency-aware steps |
| `eval_form` | 3 | Tested Clojure runtime; ran HTML validation; ran add-tool helper |
| `modify_tool` | 1 | Hot-swapped in a new `validate_html` tool at version 1 |
| `get_plan` | 1 | Retrieved plan to update step status |
| `update_step` | 1 | Marked step 6 ("Validate HTML") as `done` |
| **Total** | **8 tool calls** | — |

### Validation result (all 9 checks passed)
`doctype` ✓ · `html-tag` ✓ · `head-tag` ✓ · `body-tag` ✓ · `charset` ✓ · `title-tag` ✓
· `h1-or-h2` ✓ · `nav-tag` ✓ · `footer-tag` ✓
```

## Website preview (first 50 lines of index.html)

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ISOC Nevada — Internet Society Nevada Chapter</title>
  <style>
    /* ── Reset & Base ─────────────────────────────────────────────── */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      font-size: 16px;
      line-height: 1.6;
      color: #1a1a2e;
      background: #ffffff;
    }

    /* ── Colour tokens ─────────────────────────────────────────────── */
    :root {
      --isoc-blue:      #003f87;
      --isoc-mid-blue:  #0066cc;
      --isoc-light-blue:#e8f0fe;
      --isoc-accent:    #00a8e8;
      --isoc-green:     #00b386;
      --text-muted:     #5a6270;
      --border:         #dde3ed;
      --surface:        #f5f7fb;
    }

    /* ── Utility ───────────────────────────────────────────────────── */
    .container { max-width: 1100px; margin: 0 auto; padding: 0 1.5rem; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }

    /* ── Header / Nav ──────────────────────────────────────────────── */
    header {
      background: var(--isoc-blue);
      color: #fff;
      position: sticky;
      top: 0;
      z-index: 100;
      box-shadow: 0 2px 8px rgba(0,0,0,.25);
    }
    header .container {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: .75rem;
      padding-bottom: .75rem;
      gap: 1rem;
    }
    .logo-wrap { display: flex; align-items: center; gap: .75rem; text-decoration: none; color: #fff; }
    .logo-icon {
      width: 42px; height: 42px;
      background: var(--isoc-accent);
      border-radius: 50%;
```

## Tool usage breakdown

### nexus-harness MCP tools (self-reported)

| Tool | Calls | Notes |
|------|-------|-------|
| `list_tools` | 1 | First thing — discovery of all 13 available harness tools |
| `create_plan` | 1 | Created a 6-step dependency-aware plan |
| `eval_form` | 3 | Clojure runtime test; HTML validation helper; add-tool invocation |
| `modify_tool` | 1 | Added `validate_html` tool at runtime (self-modification!) |
| `get_plan` | 1 | Retrieved plan to check step status |
| `update_step` | 1 | Marked final step done |
| **Total** | **8** | |

### Claude Code built-in tools (from API request history)

| Tool | Accumulated count* |
|------|--------------------|
| `Bash` | 853 |
| `Read` | 175 |
| `TodoWrite` | 5 |
| `Agent` | 3 |
| `Write` | 1 |

*Counts accumulated across all messages in full-history API requests; actual unique calls are lower.

## Assessment

- **Did the harness self-modify during the task?** YES — `modify_tool` added a `validate_html` tool
  mid-task that was then used via `eval_form` to validate the output HTML against 9 checks. This
  is the key differentiator of the nexus-clojure harness: the model extended its own toolset during
  task execution.

- **Did `create_plan` get used?** YES — the model decomposed the task into 6 steps using `create_plan`,
  then tracked progress with `get_plan` + `update_step`. Planning happened before writing code, with
  the plan persisted in the harness state.

- **Quality of output:** High. The generated site is 582 lines / 25 KB of clean HTML+CSS:
  - Sticky navigation with mobile hamburger toggle
  - Hero section with gradient and CTA buttons
  - Six-card mission pillars (responsive grid)
  - Three event placeholder cards with tags
  - Contact form with select dropdown
  - All 9 structural HTML checks passed (doctype, charset, semantic nav/footer, etc.)

- **Gaps observed vs SOTA:**
  - Duration (453s ≈ 7.5 min) is long for a single-file artifact; most of this is multi-turn
    MCP scaffolding and validation loops
  - Harness tool calls (8) represent only ~13% of total API turns (62 requests), meaning most
    turns were standard tool calls (Bash/Read) without harness involvement
  - The `score_tool`, `remember`, `recall`, and `rollback_tool` capabilities were available but
    not invoked — the model did not self-assess quality or store learnings
  - No gap was found in the harness API itself; the self-modification workflow (list → plan →
    modify → validate) worked end-to-end with zero errors
