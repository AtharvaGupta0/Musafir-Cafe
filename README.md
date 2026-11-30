# Musafir Café

[![Musafir Café — Interactive Presentation](docs/Presentation_page.png)](https://atharvagupta0.github.io/Musafir-Cafe/presentation/index.html#slide-1)

*Click the preview above to open the interactive presentation.*

An AI-built café website, grounded chatbot, and AI failure-diagnosis study set around a Bidholi café in the foothills of Mussoorie.

The point of this project wasn't just getting AI tools to ship a working café website (CS-1) and customer FAQ chatbot (CS-2). The harder and more important half was trying to break both of them, documenting where the models hallucinated, drifted, or leaned on biased defaults, and fixing the underlying engineering flaws.

> **Note on naming:** All customer-facing pages, the chatbot widget, and the admin portal use **Musafir Café / Café Musafir**. Early experiment logs and some original repository filenames keep **Café Fernweh** so historical evaluation records stay untouched and auditable.

---

## What's in This Repository

```text
Musafir-Cafe/
├── Website/        # Unified café site, Hono Node server, SQLite DB, admin portal & embedded widget
├── ChatBot/        # Standalone Cloudflare Worker + D1 chatbot and 24-case evaluation harness
├── presentation/   # Interactive spiral-bound scrapbook HTML deck (open index.html directly)
├── docs/           # Architecture diagram and documentation assets
├── render.yaml     # Render deployment blueprint (serves from Website/)
└── AGENTS.md       # Team ownership rules and contributor conventions
```

- **`Website/`** — Multi-page café experience (home scroll cinema, 8 menu categories, story, gallery, cart + UPI QR checkout, table bookings) unified with a `node:sqlite` database, admin management portal, and the embedded `<cafe-chatbot>` Shadow-DOM widget.
- **`ChatBot/`** — Standalone React/Vite chat interface, Cloudflare Workers + Hono backend, D1 schema/seeds, and the `experiments/` suite that compares four grounding modes (A through D) across 24 test prompts.
- **`presentation/`** — Self-contained interactive HTML presentation styled as a physical spiral-bound kraft scrapbook. Includes a live chatbot sandbox, website defect pinboard, filterable 12-case failure log, and full keyboard navigation.

---

## Viewing the Presentation

No build step or local server is needed. Open [`presentation/index.html`](presentation/index.html) directly in any modern browser.

### Presentation Controls

| Key | Action |
| --- | --- |
| `→` / `↓` / `Space` | Next slide (3D page-roll around the left spiral) |
| `←` / `↑` / `Backspace` | Previous slide |
| `[` / `]` | Cycle tabs or defect pins on the current slide |
| `Tab` then `←` / `→` / `↑` / `↓` | Move between focused tabs, pinboards, or chips (`Esc` returns to slide nav) |
| `1`–`9`, `0`, `-`, `=` | Jump straight to slides 1–12 |
| `B` | Hide or restore the top and bottom navigation bars |
| `G` or `O` | Open the 12-slide contact sheet grid |
| `N` | Toggle presenter speaker notes |
| `F` | Toggle fullscreen mode |
| `?` or `H` | Open keyboard shortcut help |

---

## What We Found When We Tried to Break the AI

### 1. Café Website Critique (CS-1)
Generating a multi-page website with AI gave us fast visual polish, but auditing the raw prototype surfaced several real issues:
- **Template & brand leakage:** Leftover `AURA ROASTERS` headers in CSS/JS and requests for 230 missing keyframe images (`frames/shot1/...`).
- **Hallucinated geography:** Pages claiming to be in Bidholi (Mussoorie foothills) printed GPS coordinates (`32.2190° N, 76.3234° E`) that actually point to Dharamshala, 350+ km away.
- **Cross-system price drift:** Early website seed data priced Classic Espresso at `₹195`, while the chatbot database priced Espresso at `₹90`.
- **Bloated, mismatched seams:** Repeated Material Symbols `<link>` tags (7–8 copies per page), runtime Tailwind CDN dependency, and conflicting dark/light header-to-body palettes.

These findings fed directly into the unified `Website/` build, which compiled Tailwind CSS locally, wired a single SQLite source of truth, and embedded the `<cafe-chatbot>` widget cleanly.

### 2. ChatBot Evaluation & AI Flaws (CS-2)
We evaluated `gemini-3.5-flash-lite` (temperature `0.3`, prompt `2026-11-10.1`) across **24 test cases** (`16` dev + `8` held-out) under four server-side grounding configurations (`96` runs total, `92` analyzable after excluding `4` transient HTTP 500s):

| Mode | Setup | Factual Accuracy | Hallucination Fails | Equiv-Question Consistency |
| --- | --- | --- | --- | --- |
| **A** | `none` (ungrounded baseline) | 66.7% (4/6) | 16.7% (1/6) | 100.0% (2/2) |
| **B** | `menu_context` (static menu in prompt) | **83.3% (10/12)** | 0.0% (0/12) | 100.0% (1/1) |
| **C** | `retrieval` (SQLite tool calls) | 42.9% (6/14) | 0.0% (0/14) | **0.0% (0/3)** |
| **D** | `retrieval_validation` (tools + regex/DB checks) | 28.6% (4/14) | 0.0% (0/14) | **0.0% (0/3)** |

Key takeaways from the failure logs (`ChatBot/experiments/`):
- **More tooling didn't automatically mean higher accuracy:** Static menu context (Mode B) beat database retrieval and validation because multi-hop tool routing introduced brittle query choices and over-strict validator false rejections (such as flagging a user's `₹150` budget cap as an invalid menu price in `EVAL-008`).
- **Unverified allergens are a safety hazard:** In `0002_seed.sql`, Espresso has `Almonds` marked `verified = 0` (possible grinder cross-contact). Guessing "nut-free" from generic coffee knowledge is unsafe, so `unknown` must always trigger refusal.
- **Prompt over-specialisation mimics overfitting:** Even though Gemini's weights were frozen, tuning retrieval paths caused equivalent-question consistency to collapse from `100%` (A/B) to `0%` (C/D) when `"plant-based milk drinks under ₹200"` (`EVAL-011`) returned 7 drinks while `"vegan drinks < ₹200"` (`EVAL-012`) returned only Mint Lemonade.
- **Recommendation bias & context amnesia:** Mode B nudged first-listed items (`EVAL-017`: Veg Samosa over Masala Peanuts), while multi-turn follow-ups (`EVAL-015`) dropped the `"Coffee"` constraint until we added temperature SQL filtering and `search_products` state inheritance.
- **Experimental validity matters:** An early audit (`ChatBot/experiments/VALIDITY-AUDIT.md`) caught missing `DEV_ADMIN_TOKEN` configs silently downgrading Mode A requests to Mode D. We replaced silent fallbacks with strict `HTTP 403` rejections and excluded simulated demo rows from model metrics.

Post-audit engineering fixes across `menu.ts`, `state.ts`, `validation.ts`, `orchestration.ts`, and `runner.ts` are backed by 79 unit tests (including 15 new regression tests); Gemini free-tier quota was exhausted before a full live A–D re-run could finish, so the original `live-results.jsonl` remains our primary evidence.

---

## Running Locally

### Unified App (`Website/`, Node >= 22.5.0)
```bash
cd Website
npm run up
```
Or step by step:
```bash
cd Website
npm install
npm run build
npm run db:seed
npm start
```

### Standalone ChatBot & Evaluation Harness (`ChatBot/`)
```bash
cd ChatBot
npm install
npm run db:init
npm run typecheck
npm test
```
Run the local backend (`localhost:8787`) and frontend (`localhost:5173`) in separate terminals:
```bash
npm run dev:server
npm run dev:client
```
See [`ChatBot/README.md`](ChatBot/README.md) for widget embedding, admin setup, and running `experiments/runner.ts`.

---

## Team

- **Arnav** — Website Development
- **Atharva Gupta** — ChatBot Developer & Presentation Making
- **Harshil** — Debugging & AI Workflow
- **Kartikey** — Quality Assurance
- **Shubh** — Debugging
- **Tanisq** — Website Development

---

## System Architecture

![Musafir Café System Architecture](docs/architecture-diagram.png)
