<p align="center">
  <img src="./assets/logo.svg" alt="DeckQuanta Logo — Created by Lucas Brito Maia & Lukie Labs" width="460" />
</p>

<h1 align="center">DeckQuanta</h1>

<p align="center">
  <strong>Markdown Presentation Deck Engine & BroadcastChannel Presenter Console</strong><br/>
  Built by <strong>Lucas Brito Maia &amp; Lukie Labs</strong> •
  <a href="https://lukie.com.br">lukie.com.br</a> •
  <a href="https://github.com/lucasbritomaia">GitHub (@lucasbritomaia)</a> •
  <a href="https://www.linkedin.com/in/lucasbritomaia/">LinkedIn</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Lukie_Labs-Project_%23013-14d4f4?style=flat-square&labelColor=090d14" alt="Lukie Labs #013" />
  <img src="https://img.shields.io/badge/License-MIT-16d39a?style=flat-square&labelColor=090d14" alt="MIT License" />
  <img src="https://img.shields.io/badge/Tests-Passing-16d39a?style=flat-square&labelColor=090d14" alt="Tests Passing" />
</p>

---

## What DeckQuanta Is & Why I Built It

**DeckQuanta** is a developer-centric Markdown presentation slide engine featuring zero-server **`BroadcastChannel` dual-screen presenter synchronization**, live talk timers, private speaker notes, and single-file `.html` offline deck bundling.

When preparing system architecture briefings, post-mortems, or engineering tech talks, dragging boxes around in cloud slide tools slows me down and makes version control impossible. I want my slides written in plain Git-friendly Markdown with crisp code blocks and telemetry metric cards — plus a real dual-monitor Presenter Console with speaker notes and a timer that works offline at a conference venue without needing a WebSocket server.

I engineered DeckQuanta to compile `---`-delimited Markdown with layout directives (`[layout: title]`, `[layout: metrics]`, `[layout: split]`) and synchronize the audience screen with a pop-out presenter window natively via the browser's `BroadcastChannel` bus.

---

## Key Advantages of Using DeckQuanta

- **Zero-Server Dual-Screen Presenter Console:** Uses native **`BroadcastChannel` IPC** to keep your fullscreen audience projector tab and private speaker-notes/timer window locked in sub-millisecond sync — even with Wi-Fi turned off.
- **Git-Native Markdown & Layout Directives:** Write slides, split two-column architecture comparisons, KPI telemetry grids, syntax-highlighted code snippets, and `Note:` speaker prompts in pure text.
- **1-Click Single-File `.HTML` Offline Bundler:** Export your entire compiled presentation (styles, slides, keyboard navigation, and theme) as one self-contained `.html` file you can open from a USB stick on any machine.
- **Vector Landscape `@page` PDF Printing:** Dedicated print stylesheets let you generate crisp PDF slide handouts straight from the browser.
- **Zero Vendor Lock-In:** Replaces **Pitch Pro ($20/mo)** and **Gamma ($18/mo)** for technical presentations and architecture reviews.

---

## Architecture & How It Works Under the Hood

**Core Stack:** `Markdown Slide Compiler` • `BroadcastChannel Dual-Screen Sync` • `Presenter Timer & Notes` • `Single-File HTML Export` • `Vanilla CSS`

- Markdown `---` slide compiler supporting layout directives, code highlighting, metric cards, and private speaker notes.
- Zero-server **`BroadcastChannel` cross-window synchronization** linking the main audience projection tab with a pop-out Presenter Console (elapsed talk timer, next-slide preview, and virtual laser pointer).
- 1-click self-contained single-file `.html` presentation bundler and landscape `@page` vector PDF print support.

```mermaid
flowchart LR
    MD["Markdown Deck + Layout Directives + Speaker Notes"] --> PARSE["Slide AST & Code Syntax Tokenizer"]
    PARSE --> AUD["Fullscreen Audience Stage"]
    PARSE --> PRES["Pop-Out Presenter Console (Notes + Timer)"]
    AUD <-->|"BroadcastChannel Real-Time Sync"| PRES
```

### Typical Workflow

1. Open `index.html`, edit Markdown slides on the left, and navigate with `←` / `→` arrow keys or fullscreen mode.
2. Launch the synchronized Presenter Console in a second browser window to track speaker notes and talk timing.
3. Export a standalone single-file `.html` deck for offline conference delivery.

---

## Commercial SaaS vs. DeckQuanta

| Dimension | Paid Commercial SaaS (Pitch Pro ($20/mo) & Gamma ($18/mo)) | DeckQuanta (Lukie Labs) |
| :--- | :--- | :--- |
| **Cost & Quotas** | Recurring monthly per-seat subscriptions & strict usage caps | **100% Free & Open-Source (MIT License)** |
| **Data Custody & Privacy** | Mandatory cloud uploads & third-party vendor data retention | **100% Local-First Client-Side Execution (`0` Server Uploads)** |
| **Onboarding Friction** | Forced account creation, trials, and paywall gates | **Instant Execution — Clone or Open & Run** |
| **Verification & Auditability** | Closed proprietary black box | **Readable Source Code + Automated `npm test` Suite** |

---

## Quickstart & Local Setup

### Option 1 — Instant Local Run
```bash
git clone https://github.com/lucasbritomaia/deckquanta.git
cd deckquanta
npm start
```
Then open `http://localhost:8013` (or open `index.html` directly in any modern Chromium, Firefox, or Safari browser).

---

## Automated Quality Gate (`npm test`)

Every repository I publish at **Lukie Labs** ships with automated structural, SVG asset, DOM accessibility, and core algorithmic unit tests executed via Node's native test runner and enforced on every push through GitHub Actions (`.github/workflows/ci.yml`):

```bash
node --check app.js
npm test
```

---

## Repository Structure

```text
deckquanta/
├── assets/
│   ├── logo.svg            # Bespoke DeckQuanta horizontal brand lockup
│   └── icon.svg            # Geometric emblem & browser favicon
├── docs/
│   ├── ARCHITECTURE.md     # Deep dive into internal algorithms & invariants
│   ├── USAGE_GUIDE.md      # Step-by-step workflow & troubleshooting guide
│   └── GITHUB_PUBLISHING.md# Release metadata & deployment checklist
├── tests/
│   └── test_suite.mjs      # Automated unit, DOM, SVG & guardrail tests
├── .github/workflows/
│   └── ci.yml              # GitHub Actions CI quality gate
├── index.html              # Semantic WCAG 2.1 AA studio interface
├── styles.css              # High-contrast aerospace-instrument design tokens
├── app.js                  # Core domain engine & UI controller
├── repo-manifest.json      # Structured project & portfolio metadata
├── package.json            # Scripts & package configuration
└── LICENSE                 # MIT License — Lucas Brito Maia & Lukie Labs
```

## Documentation

- [**Technical Architecture & Internals**](./docs/ARCHITECTURE.md)
- [**Installation & Complete Usage Guide**](./docs/USAGE_GUIDE.md)
- [**Publishing & Release Runbook**](./docs/GITHUB_PUBLISHING.md)

---

## About Me — Lucas Brito Maia

Hi! I'm **Lucas Brito Maia**, a **QA Automation Engineer (SDET) & Full-Stack Software Engineer** and the founder of [**Lukie Labs**](https://lukie.com.br).

I have **8+ years of hands-on experience** building, testing, and securing production web applications — including nearly **6 years working on-site and hybrid in California** at [**Sauce Labs**](https://saucelabs.com) (San Francisco), [**Checkr**](https://checkr.com) (San Francisco), and **San Diego State University (SDSU)**, before founding **Lukie Labs** in **Curitiba, Paraná, Brazil (`UTC-3`)**, where I build full-stack software, developer tooling, and automated quality/security pipelines in **Python, TypeScript, JavaScript, React/Next.js, FastAPI, PostgreSQL, and Playwright**.

Presenting architecture designs and QA metrics clearly to both engineers and stakeholders has been a constant part of my work from San Francisco tech teams to Lukie Labs. DeckQuanta is built for technical storytellers.

**Connect with me & explore the rest of the Lukie Labs Open-Source Suite (`#001`–`#020`):**
- **Portfolio & Software Lab:** [https://lukie.com.br](https://lukie.com.br)
- **GitHub:** [https://github.com/lucasbritomaia](https://github.com/lucasbritomaia)
- **LinkedIn:** [https://www.linkedin.com/in/lucasbritomaia/](https://www.linkedin.com/in/lucasbritomaia/)

Topics: `#presentation-deck` `#markdown-slides` `#broadcast-channel` `#developer-talks` `#lukie-labs`
