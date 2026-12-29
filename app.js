/* ==========================================================================
   #013 SLIDEMARK STUDIO — CORE MARKDOWN COMPILER, SYNTAX TOKENIZER & SYNC
   Made by Lucas Brito Maia & Lukie Labs (https://lukie.com.br)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY_MD = 'lukie_deckquanta_markdown_v1';
  const STORAGE_KEY_ACCENT = 'lukie_deckquanta_accent_v1';
  const CHANNEL_NAME = 'lukie_deckquanta_sync';

  const DEMO_TALK_MARKDOWN = `[layout: title]
# Scaling Async APIs & Postgres RLS
### Zero-Trust Multi-Tenant Data Planes at 48,000 req/s
**Lucas Brito Maia & Lukie Labs** • Principal Systems Architecture Briefing
- Live Production Blueprint • FastAPI + AsyncPG + PgBouncer + PostgreSQL 17
- Reference & Open-Source Suite: \`https://lukie.com.br\`

Note:
Welcome everyone! Today we are dissecting how we scaled an async multi-tenant API tier to 48,000 requests per second while enforcing cryptographic-grade tenant isolation directly inside PostgreSQL Row-Level Security. Emphasize that zero cross-tenant data leaks occurred across 14 billion ledger queries.

---

[layout: metrics]
## Production Multi-Tenant Telemetry
Benchmark captured across 8 primary read/write shards under sustained fintech webhook + API traffic:
- **48,200 RPS** | Sustained Throughput | 16-vCPU Postgres 17 + PgBouncer transaction pool
- **3.4 ms** | P99 Query Latency | Only +0.28 ms RLS policy evaluation overhead
- **74%** | Pool Memory Reduction | Multiplexing 4,000 async workers onto 120 DB backends
- **0 Leaks** | Isolation Invariant | Enforced via FORCE ROW LEVEL SECURITY

Note:
Walk through the four telemetry pillars. Listeners often assume Postgres RLS adds 25-40% latency overhead—point out the 3.4ms P99 number and tell them Slide 4 reveals the exact planner trick that makes RLS virtually free.

---

[layout: split]
## The Async Connection Pool Trap
Naive session-level \`SET app.tenant_id\` **will leak tenant context** when PgBouncer runs in transaction pooling mode or an async coroutine yields mid-request.

- **Broken Pattern:** Session GUC persists on recycled pooled connection
- **Safe Pattern:** Wrap every request unit-of-work in \`BEGIN\` + \`SET LOCAL\`
- \`SET LOCAL\` auto-resets at \`COMMIT\` or \`ROLLBACK\` boundary

||

\`\`\`python
# Safe transaction-scoped RLS context in AsyncPG / FastAPI
async def tenant_tx(pool, tenant_uuid: str):
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute(
                "SELECT set_config('app.current_tenant', $1, true)",
                str(tenant_uuid),
            )
            yield conn
\`\`\`

Note:
Highlight the third parameter \`true\` in \`set_config('app.current_tenant', $1, true)\`. That boolean \`is_local=true\` scopes the setting strictly to the current transaction. Even if an unhandled exception aborts the coroutine, PgBouncer never hands a dirty tenant context to the next caller.

---

[layout: split]
## Zero-Leak Postgres RLS Policy
Calling \`current_setting()\` bare inside a \`USING\` clause forces PostgreSQL to re-evaluate the function **for every candidate row**. Wrapping it in \`(SELECT ...)\` hoists it into a single cached \`InitPlan\`!

- Always pair \`ENABLE\` with \`FORCE ROW LEVEL SECURITY\`
- Use non-superuser app role (\`NOBYPASSRLS\`)
- Cast once inside subselect for clean B-Tree index binding

||

\`\`\`sql
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON ledger_entries
  AS RESTRICTIVE
  FOR ALL
  TO api_runtime_role
  USING (
    tenant_id = (
      SELECT NULLIF(current_setting('app.current_tenant', true), '')::uuid
    )
  );
\`\`\`

Note:
This slide is the highest-leverage takeaway of the entire talk. Wrapping \`current_setting\` inside \`(SELECT ...)\` turns a volatile per-tuple call into a constant InitPlan parameter evaluated once per query plan! Also point out \`NULLIF(..., '')\` so an unset variable safely evaluates to NULL and returns zero rows instead of throwing or leaking.

---

[layout: split]
## Composite Indexing & Bypass Traps
Row-Level Security predicates merge with user \`WHERE\` clauses. Your B-Tree indexes **must lead with \`tenant_id\`** so index scans partition immediately by tenant slice.

- Prefix composite indexes with \`tenant_id\`
- Audit \`SECURITY DEFINER\` functions—they execute as owner!
- Ban table-owner roles from application connection strings

||

\`\`\`sql
-- Covering composite index tailored for RLS + keyset pagination
CREATE INDEX CONCURRENTLY idx_ledger_tenant_created
  ON ledger_entries (tenant_id, created_at DESC, id DESC)
  INCLUDE (amount_cents, currency, status);
\`\`\`

Note:
Remind engineers about two classic footguns: running migrations and runtime traffic under the same Postgres role (table owners bypass RLS unless FORCE ROW LEVEL SECURITY is set), and views/functions marked SECURITY DEFINER without explicit tenant checks.

---

[layout: metrics]
## InitPlan Subselect Benchmark (10M Rows)
Direct \`EXPLAIN (ANALYZE, BUFFERS)\` comparison on a 10-million-row partitioned ledger table:
- **142.6 ms** | Bare current_setting() | Evaluated 280,000 times during scan
- **2.8 ms** | Cached (SELECT ...) | Single InitPlan param + Index Only Scan
- **50.9x** | Query Speedup | Zero application SQL changes required
- **11 Buffers** | Shared Hits | Down from 18,420 heap page reads

Note:
Pause for three seconds here to let the 142.6ms -> 2.8ms drop sink in. One pair of parentheses around SELECT inside the RLS policy unlocked a 50.9x speedup and dropped buffer touches to 11 pages.

---

[layout: quote]
## Defense-in-Depth Data Invariant
> "Application-layer WHERE tenant_id = $1 filters are a developer convenience. Database-enforced FORCE ROW LEVEL SECURITY with transaction-local GUCs is an architectural invariant."

**Lucas Brito Maia** — Founder & Principal Engineer, Lukie Labs (\`lukie.com.br\`)

Note:
Deliver this quote slowly. In multi-tenant SaaS and fintech systems, a single missing ORM filter on a new join endpoint shouldn't become a company-ending breach. Postgres RLS makes cross-tenant reads structurally impossible at the storage engine boundary.

---

[layout: split]
## Production Rollout Checklist
Ship multi-tenant RLS safely in four incremental phases without downtime:

1. Create dedicated \`api_runtime_role\` with \`NOBYPASSRLS\`
2. Backfill composite \`(tenant_id, ...)\` covering indexes \`CONCURRENTLY\`
3. Inject \`set_config(..., true)\` middleware & verify GUC telemetry
4. Enable + \`FORCE ROW LEVEL SECURITY\` per table inside brief lock timeout

||

### Open-Source Reference & Contact
- **Author:** Lucas Brito Maia & Lukie Labs
- **Suite & Blueprints:** [https://lukie.com.br](https://lukie.com.br)
- **LinkedIn:** [https://linkedin.com/in/lucasbritomaia](https://linkedin.com/in/lucasbritomaia)
- **Deck Tool:** Built live in **#013 DeckQuanta**

Note:
Wrap up with the four-step zero-downtime rollout sequence—especially setting \`SET lock_timeout = '1500ms'\` when flipping ALTER TABLE ENABLE ROW LEVEL SECURITY on hot tables. Thank the audience and invite questions!`;

  // Application State
  const state = {
    markdown: '',
    slides: [],
    currentIndex: 0,
    accent: 'cyan',
    viewMode: 'studio', // 'studio' | 'presenter'
    laserEnabled: false,
    laserActive: false,
    laserX: 0.5,
    laserY: 0.5,
    timerRunning: false,
    timerElapsedMs: 0,
    timerLastTick: 0,
    notesFontSizeRem: 1.02,
    isBroadcastUpdate: false
  };

  // DOM References
  const el = {
    editor: document.getElementById('markdown-editor'),
    accentSelect: document.getElementById('deck-accent-select'),
    followCursor: document.getElementById('follow-cursor-checkbox'),
    editorStats: document.getElementById('editor-stats-readout'),
    studioWorkspace: document.getElementById('studio-workspace'),
    presenterWorkspace: document.getElementById('presenter-workspace'),
    modeStudioBtn: document.getElementById('mode-studio-btn'),
    modePresenterBtn: document.getElementById('mode-presenter-inline-btn'),
    openPresenterWinBtn: document.getElementById('open-presenter-window-btn'),
    toggleLaserBtn: document.getElementById('toggle-laser-btn'),
    fullscreenBtn: document.getElementById('fullscreen-stage-btn'),
    loadDemoBtn: document.getElementById('load-demo-deck-btn'),
    importMdBtn: document.getElementById('import-md-btn'),
    importMdInput: document.getElementById('import-md-input'),
    exportMdBtn: document.getElementById('export-md-btn'),
    exportHtmlBtn: document.getElementById('export-html-btn'),
    printPdfBtn: document.getElementById('print-pdf-btn'),
    prevSlideBtn: document.getElementById('prev-slide-btn'),
    nextSlideBtn: document.getElementById('next-slide-btn'),
    presPrevBtn: document.getElementById('pres-prev-btn'),
    presNextBtn: document.getElementById('pres-next-btn'),
    stageViewport: document.getElementById('slide-stage-viewport'),
    stageMount: document.getElementById('stage-slide-mount'),
    stageLaserDot: document.getElementById('stage-laser-dot'),
    stageBadge: document.getElementById('stage-slide-badge'),
    filmstrip: document.getElementById('slide-filmstrip'),
    studioNotes: document.getElementById('studio-speaker-notes'),
    notesPaceBadge: document.getElementById('notes-pace-badge'),
    presCurrentViewport: document.getElementById('presenter-current-viewport'),
    presCurrentMount: document.getElementById('presenter-current-mount'),
    presLaserDot: document.getElementById('presenter-laser-dot'),
    presNextMount: document.getElementById('presenter-next-mount'),
    presSlideBadge: document.getElementById('pres-slide-badge'),
    presNextLabel: document.getElementById('pres-next-label'),
    presNotesBody: document.getElementById('presenter-notes-body'),
    presSlideStrip: document.getElementById('presenter-slide-strip'),
    presTimerDigits: document.getElementById('presenter-timer-digits'),
    presWallClock: document.getElementById('presenter-wall-clock'),
    timerToggleBtn: document.getElementById('timer-toggle-btn'),
    timerResetBtn: document.getElementById('timer-reset-btn'),
    notesFontDecBtn: document.getElementById('notes-font-dec-btn'),
    notesFontIncBtn: document.getElementById('notes-font-inc-btn'),
    telemetrySlideCount: document.getElementById('telemetry-slide-count'),
    telemetrySyncStatus: document.getElementById('telemetry-sync-status'),
    telemetryLaserStatus: document.getElementById('telemetry-laser-status'),
    telemetryTimerMini: document.getElementById('telemetry-timer-mini'),
    printContainer: document.getElementById('print-deck-container')
  };

  // BroadcastChannel Initialization
  const channel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

  function broadcast(payload) {
    if (!channel || state.isBroadcastUpdate) return;
    try {
      channel.postMessage(payload);
    } catch (_) {
      // Ignore transient broadcast serialization errors
    }
  }

  // HTML Escape Helper
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Pure-JS Syntax Highlighter (Cyan/Emerald/Amber tokens — strictly zero purple!)
  function tokenizeCode(rawCode) {
    const escaped = escapeHtml(rawCode);
    const placeholders = [];
    const stash = (cls, match) => {
      const token = `\u0000TOK${placeholders.length}\u0000`;
      placeholders.push(`<span class="${cls}">${match}</span>`);
      return token;
    };

    // 1. Comments (# ... or -- ... or // ...)
    let out = escaped.replace(/(^|\s)(#[^\n]*|--[^\n]*|\/\/[^\n]*)/gm, (full, pre, cmt) => {
      return pre + stash('tok-cmt', cmt);
    });

    // 2. Strings ('...' or "...")
    out = out.replace(/(&quot;[^&\n]*?&quot;|'[^'\n]*?')/g, (m) => stash('tok-str', m));

    // 3. Keywords (SQL, Python, TS/JS)
    const kwRegex = /\b(async|await|def|return|yield|with|as|import|from|class|if|else|for|in|const|let|function|export|SELECT|FROM|WHERE|ALTER|TABLE|ENABLE|FORCE|ROW|LEVEL|SECURITY|CREATE|POLICY|INDEX|CONCURRENTLY|ON|INCLUDE|AS|RESTRICTIVE|FOR|ALL|TO|USING|NULLIF|DESC|ASC|BEGIN|COMMIT|SET|LOCAL|true|false|NULL)\b/g;
    out = out.replace(kwRegex, (m) => stash('tok-kw', m));

    // 4. Numbers
    out = out.replace(/\b(\d+(?:\.\d+)?)\b/g, (m) => stash('tok-num', m));

    // 5. Function calls
    out = out.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)(?=\()/g, (m) => stash('tok-fn', m));

    // Restore placeholders
    out = out.replace(/\u0000TOK(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || '');
    return out;
  }

  // Inline Markdown Parser
  function parseInline(text) {
    let html = escapeHtml(text);
    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Links [label](url)
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" style="color:var(--slide-accent);text-decoration:underline;">$1</a>');
    // Bold
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return html;
  }

  // Block Markdown Renderer for a Segment of Lines
  function renderBlocks(markdownSegment) {
    const lines = markdownSegment.split(/\r?\n/);
    const htmlParts = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Fenced Code Block
      const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || 'code';
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++; // skip closing fence
        htmlParts.push(
          `<div class="sm-code-block"><div class="sm-code-lang">${escapeHtml(lang)}</div><pre><code>${tokenizeCode(codeLines.join('\n'))}</code></pre></div>`
        );
        continue;
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        htmlParts.push(`<h${level}>${parseInline(hMatch[2])}</h${level}>`);
        i++;
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        htmlParts.push(`<blockquote><p>${parseInline(quoteLines.join(' '))}</p></blockquote>`);
        continue;
      }

      // GFM Table
      if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
        const parseRow = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const headers = parseRow(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        const thead = `<thead><tr>${headers.map((h) => `<th>${parseInline(h)}</th>`).join('')}</tr></thead>`;
        const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${parseInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
        htmlParts.push(`<table class="sm-slide-table">${thead}${tbody}</table>`);
        continue;
      }

      // Unordered List
      if (/^[-*]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
          i++;
        }
        htmlParts.push(`<ul>${items.map((it) => `<li>${parseInline(it)}</li>`).join('')}</ul>`);
        continue;
      }

      // Ordered List
      if (/^\d+\.\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        htmlParts.push(`<ol>${items.map((it) => `<li>${parseInline(it)}</li>`).join('')}</ol>`);
        continue;
      }

      // Standard Paragraph
      htmlParts.push(`<p>${parseInline(trimmed)}</p>`);
      i++;
    }

    return htmlParts.join('\n');
  }

  // Split raw Markdown into slide objects respecting fenced code blocks
  function parseDeck(rawMarkdown) {
    const lines = rawMarkdown.split(/\r?\n/);
    const rawSlides = [];
    let currentLines = [];
    let startOffset = 0;
    let charPos = 0;
    let inFence = false;

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        inFence = !inFence;
      }

      if (!inFence && /^---\s*$/.test(trimmed)) {
        rawSlides.push({
          raw: currentLines.join('\n'),
          startChar: startOffset,
          endChar: charPos
        });
        currentLines = [];
        charPos += line.length + 1;
        startOffset = charPos;
      } else {
        currentLines.push(line);
        charPos += line.length + 1;
      }
    }

    rawSlides.push({
      raw: currentLines.join('\n'),
      startChar: startOffset,
      endChar: charPos
    });

    return rawSlides
      .filter((s, idx) => s.raw.trim().length > 0 || idx === 0)
      .map((s, idx) => compileSlide(s, idx));
  }

  function compileSlide(slideChunk, index) {
    const lines = slideChunk.raw.split(/\r?\n/);
    let layout = 'default';
    const contentLines = [];
    const noteLines = [];
    let inNote = false;
    let inFence = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        inFence = !inFence;
      }

      if (!inFence && !inNote) {
        const layoutMatch = trimmed.match(/^\[layout:\s*(split|metrics|quote|title|default)\s*\]$/i);
        if (layoutMatch) {
          layout = layoutMatch[1].toLowerCase();
          continue;
        }
        const noteStart = line.match(/^\s*Notes?:\s*(.*)$/i);
        if (noteStart) {
          inNote = true;
          if (noteStart[1].trim()) noteLines.push(noteStart[1].trim());
          continue;
        }
      }

      if (inNote) {
        noteLines.push(line);
      } else {
        contentLines.push(line);
      }
    }

    const contentRaw = contentLines.join('\n').trim();
    const notes = noteLines.join('\n').trim();

    // Extract clean slide title for filmstrip
    const headingMatch = contentRaw.match(/^#{1,3}\s+(.+)$/m);
    const title = headingMatch
      ? headingMatch[1].replace(/[*`]/g, '').trim()
      : `Slide ${String(index + 1).padStart(2, '0')}`;

    const bodyHtml = buildSlideLayoutHtml(contentRaw, layout);

    return {
      index,
      layout,
      title,
      notes,
      bodyHtml,
      startChar: slideChunk.startChar,
      endChar: slideChunk.endChar
    };
  }

  function buildSlideLayoutHtml(contentRaw, layout) {
    if (layout === 'title') {
      const lines = contentRaw.split(/\r?\n/);
      const h1Idx = lines.findIndex((l) => /^#\s+/.test(l.trim()));
      if (h1Idx !== -1) {
        const h1Html = renderBlocks(lines[h1Idx]);
        const restHtml = renderBlocks(lines.filter((_, i) => i !== h1Idx).join('\n'));
        return `<div class="sm-layout-title">${h1Html}<div class="sm-title-rule"></div>${restHtml}</div>`;
      }
      return `<div class="sm-layout-title">${renderBlocks(contentRaw)}</div>`;
    }

    if (layout === 'split') {
      // Extract top heading across full width if present, then split columns on `||` or before first code fence
      const lines = contentRaw.split(/\r?\n/);
      let headerLine = '';
      let bodyLines = lines;
      const firstNonEmpty = lines.findIndex((l) => l.trim().length > 0);
      if (firstNonEmpty !== -1 && /^#{1,2}\s+/.test(lines[firstNonEmpty].trim())) {
        headerLine = lines[firstNonEmpty];
        bodyLines = lines.slice(firstNonEmpty + 1);
      }

      const bodyJoined = bodyLines.join('\n');
      let leftMd = '';
      let rightMd = '';

      if (/^\s*\|\|\s*$/m.test(bodyJoined)) {
        const parts = bodyJoined.split(/^\s*\|\|\s*$/m);
        leftMd = parts[0] || '';
        rightMd = parts.slice(1).join('\n') || '';
      } else {
        const fencePos = bodyJoined.indexOf('```');
        if (fencePos > 0) {
          leftMd = bodyJoined.slice(0, fencePos);
          rightMd = bodyJoined.slice(fencePos);
        } else {
          const mid = Math.ceil(bodyLines.length / 2);
          leftMd = bodyLines.slice(0, mid).join('\n');
          rightMd = bodyLines.slice(mid).join('\n');
        }
      }

      return `${headerLine ? renderBlocks(headerLine) : ''}
        <div class="sm-layout-split">
          <div>${renderBlocks(leftMd)}</div>
          <div>${renderBlocks(rightMd)}</div>
        </div>`;
    }

    if (layout === 'metrics') {
      const lines = contentRaw.split(/\r?\n/);
      const proseLines = [];
      const metricTiles = [];

      for (const line of lines) {
        const trimmed = line.trim();
        if (/^[-*]\s+/.test(trimmed) && trimmed.includes('|')) {
          const parts = trimmed.replace(/^[-*]\s+/, '').split('|').map((s) => s.trim());
          const valRaw = (parts[0] || '').replace(/\*\*/g, '');
          const lblRaw = parts[1] || '';
          const subRaw = parts[2] || '';
          metricTiles.push(
            `<div class="sm-metric-tile">
              <div class="sm-metric-val">${escapeHtml(valRaw)}</div>
              <div class="sm-metric-lbl">${parseInline(lblRaw)}</div>
              ${subRaw ? `<div class="sm-metric-sub">${parseInline(subRaw)}</div>` : ''}
            </div>`
          );
        } else {
          proseLines.push(line);
        }
      }

      return `${renderBlocks(proseLines.join('\n'))}
        ${metricTiles.length ? `<div class="sm-metrics-grid">${metricTiles.join('')}</div>` : ''}`;
    }

    if (layout === 'quote') {
      return `<div class="sm-layout-quote">${renderBlocks(contentRaw)}</div>`;
    }

    return renderBlocks(contentRaw);
  }

  function renderSlideCanvasHtml(slide, totalSlides, accent) {
    if (!slide) {
      return `<div class="sm-slide-canvas" data-accent="${escapeHtml(accent)}"><div class="sm-slide-body"><p>Empty deck.</p></div></div>`;
    }
    const num = String(slide.index + 1).padStart(2, '0');
    const tot = String(totalSlides).padStart(2, '0');
    const pct = totalSlides > 0 ? (((slide.index + 1) / totalSlides) * 100).toFixed(2) : '100';

    return `<article class="sm-slide-canvas" data-accent="${escapeHtml(accent)}">
      <div class="sm-slide-topbar">
        <span>LUKIE LABS • SLIDEMARK STUDIO</span>
        <span class="sm-slide-layout-tag">LAYOUT: ${escapeHtml(slide.layout.toUpperCase())}</span>
      </div>
      <div class="sm-slide-body">${slide.bodyHtml}</div>
      <div class="sm-slide-footer">
        <span>Lucas Brito Maia &amp; Lukie Labs • lukie.com.br</span>
        <span>${num} / ${tot}</span>
      </div>
      <div class="sm-slide-progress" style="width:${pct}%;"></div>
    </article>`;
  }

  function formatDuration(ms, includeHours = true) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (!includeHours && hrs === 0) {
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  // Render full UI from state
  function renderAll(broadcastSync = false) {
    state.slides = parseDeck(state.markdown);
    if (state.currentIndex >= state.slides.length) {
      state.currentIndex = Math.max(0, state.slides.length - 1);
    }

    const total = state.slides.length;
    const current = state.slides[state.currentIndex];
    const nextSlide = state.slides[state.currentIndex + 1] || null;
    const slideCounter = `${String(state.currentIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

    // Telemetry & Badges
    el.telemetrySlideCount.textContent = slideCounter;
    el.stageBadge.textContent = `SLIDE ${slideCounter}`;
    el.presSlideBadge.textContent = slideCounter;
    el.telemetryLaserStatus.textContent = state.laserEnabled ? 'ARMED (SYNC)' : 'STANDBY';
    el.toggleLaserBtn.classList.toggle('is-active', state.laserEnabled);
    el.stageViewport.classList.toggle('laser-enabled', state.laserEnabled);
    el.presCurrentViewport.classList.toggle('laser-enabled', true);

    // Word count stats
    const wordCount = state.markdown.trim() ? state.markdown.trim().split(/\s+/).length : 0;
    el.editorStats.textContent = `${total} slide${total === 1 ? '' : 's'} • ${wordCount} words`;

    // Nav button bounds
    el.prevSlideBtn.disabled = state.currentIndex <= 0;
    el.presPrevBtn.disabled = state.currentIndex <= 0;
    el.nextSlideBtn.disabled = state.currentIndex >= total - 1;
    el.presNextBtn.disabled = state.currentIndex >= total - 1;

    // Main Audience Stage
    el.stageMount.innerHTML = renderSlideCanvasHtml(current, total, state.accent);

    // Presenter Current + Next Stage
    el.presCurrentMount.innerHTML = renderSlideCanvasHtml(current, total, state.accent);
    if (nextSlide) {
      el.presNextLabel.textContent = `NEXT: ${String(nextSlide.index + 1).padStart(2, '0')} — ${nextSlide.title}`;
      el.presNextMount.innerHTML = renderSlideCanvasHtml(nextSlide, total, state.accent);
    } else {
      el.presNextLabel.textContent = 'END OF DECK';
      el.presNextMount.innerHTML = `<div class="sm-slide-canvas" data-accent="${escapeHtml(state.accent)}"><div class="sm-slide-body" style="text-align:center;"><h3>End of Presentation</h3><p>Final slide active on audience screen.</p></div></div>`;
    }

    // Speaker Notes & Estimated Speaking Pace (~135 wpm)
    const notesText = current && current.notes
      ? current.notes
      : 'No private speaker notes on this slide. Add a "Note:" directive at the bottom of the slide markdown.';
    el.studioNotes.textContent = notesText;
    el.presNotesBody.textContent = notesText;
    el.presNotesBody.style.fontSize = `${state.notesFontSizeRem.toFixed(2)}rem`;

    const noteWords = current && current.notes ? current.notes.split(/\s+/).filter(Boolean).length : 0;
    const estSec = Math.max(15, Math.round((noteWords / 135) * 60));
    el.notesPaceBadge.textContent = noteWords > 0 ? `~${estSec}s speaking cue (${noteWords}w)` : 'No cue';

    // Filmstrips
    const stripHtml = state.slides.map((s) => {
      const num = String(s.index + 1).padStart(2, '0');
      const activeCls = s.index === state.currentIndex ? 'is-active' : '';
      return `<button id="thumb-slide-${s.index}" type="button" class="sm-thumb-btn ${activeCls}" data-slide-idx="${s.index}">
        <span class="sm-thumb-meta"><span>#${num}</span><span>${escapeHtml(s.layout)}</span></span>
        <span class="sm-thumb-title">${escapeHtml(s.title)}</span>
      </button>`;
    }).join('');
    el.filmstrip.innerHTML = stripHtml;

    const presStripHtml = state.slides.map((s) => {
      const num = String(s.index + 1).padStart(2, '0');
      const activeCls = s.index === state.currentIndex ? 'is-active' : '';
      return `<button id="pres-thumb-slide-${s.index}" type="button" class="sm-thumb-btn ${activeCls}" data-slide-idx="${s.index}">
        <span class="sm-thumb-meta"><span>#${num}</span><span>${escapeHtml(s.layout)}</span></span>
        <span class="sm-thumb-title">${escapeHtml(s.title)}</span>
      </button>`;
    }).join('');
    el.presSlideStrip.innerHTML = presStripHtml;

    // Landscape Print Deck Container
    el.printContainer.innerHTML = state.slides
      .map((s) => `<div class="sm-print-page">${renderSlideCanvasHtml(s, total, state.accent)}</div>`)
      .join('');

    // Persist locally
    try {
      localStorage.setItem(STORAGE_KEY_MD, state.markdown);
      localStorage.setItem(STORAGE_KEY_ACCENT, state.accent);
    } catch (_) {
      // Ignore storage quota limits
    }

    if (broadcastSync) {
      broadcast({
        type: 'SYNC_STATE',
        markdown: state.markdown,
        currentIndex: state.currentIndex,
        accent: state.accent
      });
    }
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    const isPres = mode === 'presenter';
    el.studioWorkspace.classList.toggle('is-hidden', isPres);
    el.presenterWorkspace.classList.toggle('is-hidden', !isPres);
    el.modeStudioBtn.classList.toggle('is-active', !isPres);
    el.modePresenterBtn.classList.toggle('is-active', isPres);
  }

  function goToSlide(index, shouldBroadcast = true) {
    const bounded = Math.max(0, Math.min(state.slides.length - 1, index));
    if (bounded === state.currentIndex && state.slides.length > 0) return;
    state.currentIndex = bounded;
    renderAll(false);
    if (shouldBroadcast) {
      broadcast({ type: 'SLIDE_CHANGE', currentIndex: state.currentIndex });
    }
  }

  function updateLaserVisual() {
    const show = state.laserActive;
    for (const dot of [el.stageLaserDot, el.presLaserDot]) {
      dot.classList.toggle('is-visible', show);
      if (show) {
        dot.style.left = `${(state.laserX * 100).toFixed(2)}%`;
        dot.style.top = `${(state.laserY * 100).toFixed(2)}%`;
      }
    }
  }

  function bindLaserSurface(viewportEl, alwaysAllowLaser) {
    viewportEl.addEventListener('pointermove', (e) => {
      if (!alwaysAllowLaser && !state.laserEnabled) return;
      const rect = viewportEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      state.laserX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      state.laserY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      state.laserActive = true;
      updateLaserVisual();
      broadcast({
        type: 'LASER_MOVE',
        active: true,
        x: state.laserX,
        y: state.laserY
      });
    });

    viewportEl.addEventListener('pointerleave', () => {
      if (!state.laserActive) return;
      state.laserActive = false;
      updateLaserVisual();
      broadcast({ type: 'LASER_MOVE', active: false, x: state.laserX, y: state.laserY });
    });
  }

  // Insert snippet at cursor inside Markdown editor
  function insertAtCursor(snippet) {
    const start = el.editor.selectionStart || 0;
    const end = el.editor.selectionEnd || 0;
    const val = el.editor.value;
    el.editor.value = val.slice(0, start) + snippet + val.slice(end);
    const nextPos = start + snippet.length;
    el.editor.focus();
    el.editor.setSelectionRange(nextPos, nextPos);
    state.markdown = el.editor.value;
    renderAll(true);
  }

  function syncSlideFromCursor() {
    if (!el.followCursor.checked) return;
    const pos = el.editor.selectionStart || 0;
    const found = state.slides.find((s) => pos >= s.startChar && pos <= s.endChar);
    if (found && found.index !== state.currentIndex) {
      goToSlide(found.index, true);
    }
  }

  // Generate 1-Click Self-Contained Single-File HTML Presentation Export
  function exportSingleFileHtml() {
    const deckTitle = (state.slides[0] && state.slides[0].title) || 'DeckQuanta Presentation';
    const slidesJson = JSON.stringify(
      state.slides.map((s) => ({
        index: s.index,
        layout: s.layout,
        title: s.title,
        notes: s.notes,
        html: renderSlideCanvasHtml(s, state.slides.length, state.accent)
      }))
    ).replace(/<\/script/gi, '<\\/script');

    const standaloneHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(deckTitle)} — DeckQuanta (Made by Lucas Brito Maia &amp; Lukie Labs)</title>
<meta name="author" content="Lucas Brito Maia &amp; Lukie Labs">
<style>
  :root {
    --bg-void: hsl(220, 24%, 5%);
    --bg-panel: hsl(217, 20%, 11%);
    --border-subtle: hsla(210, 32%, 82%, 0.1);
    --specular-top: inset 0 1px 0 0 hsla(210, 50%, 96%, 0.09);
    --accent-cyan: hsl(188, 92%, 52%);
    --accent-cyan-soft: hsla(188, 92%, 52%, 0.14);
    --accent-emerald: hsl(158, 82%, 46%);
    --accent-emerald-soft: hsla(158, 82%, 46%, 0.14);
    --accent-amber: hsl(38, 95%, 56%);
    --accent-amber-soft: hsla(38, 95%, 56%, 0.14);
    --ink-primary: hsl(210, 28%, 96%);
    --ink-secondary: hsl(214, 16%, 72%);
    --ink-muted: hsl(215, 13%, 54%);
    --font-display: system-ui, -apple-system, 'Segoe UI', sans-serif;
    --font-sans: system-ui, -apple-system, 'Segoe UI', sans-serif;
    --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
    --radius-sm: 6px;
    --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; background: var(--bg-void); color: var(--ink-primary);
    font-family: var(--font-sans); display: flex; flex-direction: column;
  }
  .deck-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 1rem;
    padding: 0.6rem 1.2rem; background: hsla(220, 24%, 7%, 0.92); border-bottom: 1px solid var(--border-subtle);
    font-size: 0.8rem;
  }
  .deck-bar a { color: var(--accent-cyan); text-decoration: none; }
  .deck-controls { display: flex; gap: 0.45rem; align-items: center; }
  .deck-btn {
    padding: 0.35rem 0.75rem; border-radius: 5px; border: 1px solid var(--border-subtle);
    background: var(--bg-panel); color: var(--ink-primary); cursor: pointer; font-size: 0.78rem;
  }
  .stage-shell {
    flex: 1; display: flex; align-items: center; justify-content: center; padding: 1.25rem;
  }
  .stage-frame {
    width: min(1240px, 100%); aspect-ratio: 16 / 9; border: 1px solid var(--border-subtle);
    border-radius: 10px; overflow: hidden; position: relative;
  }
  .sm-slide-canvas {
    --slide-accent: var(--accent-cyan); --slide-accent-soft: var(--accent-cyan-soft);
    position: relative; width: 100%; height: 100%; padding: 2.5rem 3.2rem 3rem;
    display: flex; flex-direction: column; justify-content: center;
    background: linear-gradient(165deg, hsl(219, 24%, 9.5%) 0%, hsl(221, 26%, 6.2%) 100%);
  }
  .sm-slide-canvas[data-accent="emerald"] { --slide-accent: var(--accent-emerald); --slide-accent-soft: var(--accent-emerald-soft); }
  .sm-slide-canvas[data-accent="amber"] { --slide-accent: var(--accent-amber); --slide-accent-soft: var(--accent-amber-soft); }
  .sm-slide-topbar, .sm-slide-footer {
    position: absolute; left: 1.8rem; right: 1.8rem; display: flex; justify-content: space-between;
    font-family: var(--font-mono); font-size: 0.72rem; color: var(--ink-muted);
  }
  .sm-slide-topbar { top: 1rem; text-transform: uppercase; }
  .sm-slide-footer { bottom: 0.85rem; }
  .sm-slide-layout-tag { color: var(--slide-accent); background: var(--slide-accent-soft); padding: 0.12rem 0.45rem; border-radius: 3px; }
  .sm-slide-progress { position: absolute; bottom: 0; left: 0; height: 3px; background: var(--slide-accent); }
  .sm-slide-body h1 { margin: 0 0 0.6rem; font-size: clamp(1.6rem, 3vw, 2.5rem); }
  .sm-slide-body h2 { margin: 0 0 0.6rem; font-size: clamp(1.3rem, 2.3vw, 1.95rem); }
  .sm-slide-body h3 { margin: 0.5rem 0 0.35rem; color: var(--slide-accent); }
  .sm-slide-body p, .sm-slide-body li { color: var(--ink-secondary); line-height: 1.55; }
  .sm-slide-body li strong, .sm-slide-body p strong { color: var(--ink-primary); }
  .sm-slide-body code:not(pre code) { padding: 0.1rem 0.35rem; border-radius: 4px; background: hsla(215,25%,18%,0.8); color: var(--slide-accent); font-family: var(--font-mono); }
  .sm-code-block { margin: 0.6rem 0; border-radius: 6px; border: 1px solid var(--border-subtle); background: hsl(222, 32%, 4.5%); overflow: hidden; }
  .sm-code-lang { padding: 0.25rem 0.7rem; border-bottom: 1px solid var(--border-subtle); font-family: var(--font-mono); font-size: 0.68rem; color: var(--ink-muted); text-transform: uppercase; }
  .sm-code-block pre { margin: 0; padding: 0.75rem 0.9rem; overflow-x: auto; font-family: var(--font-mono); font-size: 0.82rem; line-height: 1.5; }
  .tok-kw { color: var(--accent-cyan); font-weight: 600; }
  .tok-str { color: var(--accent-emerald); }
  .tok-num { color: var(--accent-amber); }
  .tok-fn { color: hsl(196, 85%, 72%); }
  .tok-cmt { color: hsl(215, 14%, 48%); font-style: italic; }
  .sm-layout-title { display: flex; flex-direction: column; gap: 0.65rem; }
  .sm-title-rule { width: 64px; height: 3px; background: var(--slide-accent); }
  .sm-layout-split { display: grid; grid-template-columns: 1fr 1fr; gap: 1.4rem; align-items: center; }
  .sm-metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.8rem; margin-top: 0.7rem; }
  .sm-metric-tile { padding: 0.85rem; border-radius: 6px; background: hsla(217,22%,12%,0.8); border: 1px solid var(--border-subtle); }
  .sm-metric-val { font-size: 1.7rem; font-weight: 700; color: var(--slide-accent); }
  .sm-metric-lbl { margin-top: 0.25rem; font-family: var(--font-mono); font-size: 0.72rem; text-transform: uppercase; }
  .sm-metric-sub { margin-top: 0.2rem; font-size: 0.75rem; color: var(--ink-muted); }
  .sm-layout-quote blockquote { margin: 0; padding: 1rem 1.4rem; border-left: 3px solid var(--slide-accent); background: hsla(217,22%,12%,0.5); }
  .sm-layout-quote blockquote p { font-size: 1.4rem; color: var(--ink-primary); }
  .notes-drawer {
    display: none; padding: 0.85rem 1.25rem; background: hsl(220, 26%, 7%);
    border-top: 1px solid var(--border-subtle); color: var(--ink-secondary); font-size: 0.88rem; white-space: pre-wrap;
  }
  .notes-drawer.open { display: block; }
  .print-all { display: none; }
  @page { size: 16in 9in landscape; margin: 0; }
  @media print {
    .deck-bar, .stage-shell, .notes-drawer { display: none !important; }
    .print-all { display: block !important; }
    .print-page { width: 100vw; height: 100vh; page-break-after: always; break-after: page; }
  }
</style>
</head>
<body>
  <header class="deck-bar">
    <div><strong>${escapeHtml(deckTitle)}</strong> • Made by <strong>Lucas Brito Maia &amp; Lukie Labs</strong> (<a href="https://lukie.com.br" target="_blank" rel="noopener">lukie.com.br</a> • <a href="https://linkedin.com/in/lucasbritomaia" target="_blank" rel="noopener">LinkedIn</a>)</div>
    <div class="deck-controls">
      <button class="deck-btn" onclick="go(-1)">← Prev</button>
      <span id="idx" style="font-family:var(--font-mono);">1 / ${state.slides.length}</span>
      <button class="deck-btn" onclick="go(1)">Next →</button>
      <button class="deck-btn" onclick="toggleNotes()">Notes (N)</button>
      <button class="deck-btn" onclick="toggleFs()">Fullscreen (F)</button>
    </div>
  </header>
  <main class="stage-shell">
    <div id="frame" class="stage-frame"></div>
  </main>
  <aside id="notes" class="notes-drawer"></aside>
  <div id="print-all" class="print-all"></div>
  <script>
    const SLIDES = ${slidesJson};
    let cur = 0;
    const frame = document.getElementById('frame');
    const idxEl = document.getElementById('idx');
    const notesEl = document.getElementById('notes');
    document.getElementById('print-all').innerHTML = SLIDES.map(s => '<div class="print-page">' + s.html + '</div>').join('');
    function paint() {
      const s = SLIDES[cur];
      frame.innerHTML = s.html;
      idxEl.textContent = (cur + 1) + ' / ' + SLIDES.length;
      notesEl.textContent = s.notes || 'No speaker notes for this slide.';
    }
    function go(d) { cur = Math.max(0, Math.min(SLIDES.length - 1, cur + d)); paint(); }
    function toggleNotes() { notesEl.classList.toggle('open'); }
    function toggleFs() { if (!document.fullscreenElement) frame.requestFullscreen(); else document.exitFullscreen(); }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      if (e.key === 'f' || e.key === 'F') toggleFs();
      if (e.key === 'n' || e.key === 'N') toggleNotes();
    });
    paint();
  </script>
</body>
</html>`;

    downloadBlob(standaloneHtml, 'deckquanta-deck-export.html', 'text/html;charset=utf-8');
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Elapsed Talk Timer Loop
  function updateTimers() {
    if (state.timerRunning) {
      const now = performance.now();
      state.timerElapsedMs += now - state.timerLastTick;
      state.timerLastTick = now;
    }
    el.presTimerDigits.textContent = formatDuration(state.timerElapsedMs, true);
    el.telemetryTimerMini.textContent = formatDuration(state.timerElapsedMs, false);
    const clock = new Date();
    el.presWallClock.textContent = clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // Event Wiring
  function initEvents() {
    el.editor.addEventListener('input', () => {
      state.markdown = el.editor.value;
      renderAll(true);
    });

    el.editor.addEventListener('click', syncSlideFromCursor);
    el.editor.addEventListener('keyup', syncSlideFromCursor);

    el.accentSelect.addEventListener('change', () => {
      state.accent = el.accentSelect.value;
      renderAll(true);
    });

    el.modeStudioBtn.addEventListener('click', () => setViewMode('studio'));
    el.modePresenterBtn.addEventListener('click', () => setViewMode('presenter'));

    el.openPresenterWinBtn.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', 'presenter');
      window.open(url.toString(), 'lukie_deckquanta_presenter', 'width=1180,height=780');
    });

    el.toggleLaserBtn.addEventListener('click', () => {
      state.laserEnabled = !state.laserEnabled;
      if (!state.laserEnabled) {
        state.laserActive = false;
        updateLaserVisual();
        broadcast({ type: 'LASER_MOVE', active: false, x: state.laserX, y: state.laserY });
      }
      renderAll(false);
    });

    el.fullscreenBtn.addEventListener('click', () => {
      const target = state.viewMode === 'presenter' ? el.presCurrentViewport : el.stageViewport;
      if (!document.fullscreenElement) {
        if (target.requestFullscreen) target.requestFullscreen();
      } else if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    });

    el.loadDemoBtn.addEventListener('click', () => {
      state.markdown = DEMO_TALK_MARKDOWN;
      state.currentIndex = 0;
      el.editor.value = state.markdown;
      renderAll(true);
    });

    el.importMdBtn.addEventListener('click', () => el.importMdInput.click());
    el.importMdInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.markdown = String(reader.result || '');
        state.currentIndex = 0;
        el.editor.value = state.markdown;
        renderAll(true);
      };
      reader.readAsText(file);
      el.importMdInput.value = '';
    });

    el.exportMdBtn.addEventListener('click', () => {
      downloadBlob(state.markdown, 'deckquanta-deck.md', 'text/markdown;charset=utf-8');
    });

    el.exportHtmlBtn.addEventListener('click', exportSingleFileHtml);
    el.printPdfBtn.addEventListener('click', () => window.print());

    el.prevSlideBtn.addEventListener('click', () => goToSlide(state.currentIndex - 1, true));
    el.nextSlideBtn.addEventListener('click', () => goToSlide(state.currentIndex + 1, true));
    el.presPrevBtn.addEventListener('click', () => goToSlide(state.currentIndex - 1, true));
    el.presNextBtn.addEventListener('click', () => goToSlide(state.currentIndex + 1, true));

    // Quick-insert ribbon buttons
    document.getElementById('insert-slide-btn').addEventListener('click', () => insertAtCursor('\n\n---\n\n## New Slide Title\n- Key architectural point\n\nNote:\nSpeaker talking cue.\n'));
    document.getElementById('insert-layout-title-btn').addEventListener('click', () => insertAtCursor('[layout: title]\n'));
    document.getElementById('insert-layout-split-btn').addEventListener('click', () => insertAtCursor('[layout: split]\n'));
    document.getElementById('insert-layout-metrics-btn').addEventListener('click', () => insertAtCursor('[layout: metrics]\n- **99.99%** | Availability SLA | Multi-region active-active\n'));
    document.getElementById('insert-layout-quote-btn').addEventListener('click', () => insertAtCursor('[layout: quote]\n> "Precision architecture eliminates entire classes of operational failure."\n'));
    document.getElementById('insert-code-btn').addEventListener('click', () => insertAtCursor('\n```sql\nSELECT current_setting(\'app.current_tenant\', true);\n```\n'));
    document.getElementById('insert-note-btn').addEventListener('click', () => insertAtCursor('\nNote:\nPrivate talking point for presenter console.\n'));

    // Filmstrip delegation
    const handleThumbClick = (e) => {
      const btn = e.target.closest('[data-slide-idx]');
      if (!btn) return;
      goToSlide(Number(btn.getAttribute('data-slide-idx')), true);
    };
    el.filmstrip.addEventListener('click', handleThumbClick);
    el.presSlideStrip.addEventListener('click', handleThumbClick);

    // Timer controls
    el.timerToggleBtn.addEventListener('click', () => {
      state.timerRunning = !state.timerRunning;
      state.timerLastTick = performance.now();
      el.timerToggleBtn.textContent = state.timerRunning ? 'Pause Timer' : 'Resume Timer';
      broadcast({ type: 'TIMER_SYNC', running: state.timerRunning, elapsedMs: state.timerElapsedMs });
    });

    el.timerResetBtn.addEventListener('click', () => {
      state.timerRunning = false;
      state.timerElapsedMs = 0;
      el.timerToggleBtn.textContent = 'Start Timer';
      updateTimers();
      broadcast({ type: 'TIMER_SYNC', running: false, elapsedMs: 0 });
    });

    el.notesFontDecBtn.addEventListener('click', () => {
      state.notesFontSizeRem = Math.max(0.8, state.notesFontSizeRem - 0.1);
      el.presNotesBody.style.fontSize = `${state.notesFontSizeRem.toFixed(2)}rem`;
    });

    el.notesFontIncBtn.addEventListener('click', () => {
      state.notesFontSizeRem = Math.min(1.65, state.notesFontSizeRem + 0.1);
      el.presNotesBody.style.fontSize = `${state.notesFontSizeRem.toFixed(2)}rem`;
    });

    // Laser tracking on both stages
    bindLaserSurface(el.stageViewport, false);
    bindLaserSurface(el.presCurrentViewport, true);

    // Keyboard Shortcuts (ignored while typing inside textarea/input/select)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToSlide(state.currentIndex + 1, true);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToSlide(state.currentIndex - 1, true);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        el.fullscreenBtn.click();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        el.toggleLaserBtn.click();
      }
    });

    // BroadcastChannel Incoming Listeners
    if (channel) {
      channel.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;

        state.isBroadcastUpdate = true;
        try {
          if (msg.type === 'REQUEST_STATE') {
            channel.postMessage({
              type: 'SYNC_STATE',
              markdown: state.markdown,
              currentIndex: state.currentIndex,
              accent: state.accent
            });
          } else if (msg.type === 'SYNC_STATE') {
            state.markdown = msg.markdown;
            state.currentIndex = msg.currentIndex || 0;
            state.accent = msg.accent || 'cyan';
            el.editor.value = state.markdown;
            el.accentSelect.value = state.accent;
            renderAll(false);
            el.telemetrySyncStatus.textContent = 'LIVE PEER LINKED';
          } else if (msg.type === 'SLIDE_CHANGE') {
            state.currentIndex = msg.currentIndex || 0;
            renderAll(false);
            el.telemetrySyncStatus.textContent = 'LIVE PEER LINKED';
          } else if (msg.type === 'LASER_MOVE') {
            state.laserActive = Boolean(msg.active);
            state.laserX = Number(msg.x) || 0.5;
            state.laserY = Number(msg.y) || 0.5;
            updateLaserVisual();
          } else if (msg.type === 'TIMER_SYNC') {
            state.timerRunning = Boolean(msg.running);
            state.timerElapsedMs = Number(msg.elapsedMs) || 0;
            state.timerLastTick = performance.now();
            el.timerToggleBtn.textContent = state.timerRunning ? 'Pause Timer' : 'Start Timer';
            updateTimers();
          }
        } finally {
          state.isBroadcastUpdate = false;
        }
      });
    }
  }

  // Bootstrap Application
  function init() {
    let savedMd = '';
    let savedAccent = 'cyan';
    try {
      savedMd = localStorage.getItem(STORAGE_KEY_MD) || '';
      savedAccent = localStorage.getItem(STORAGE_KEY_ACCENT) || 'cyan';
    } catch (_) {
      // Ignore storage access errors
    }

    state.markdown = savedMd.trim() ? savedMd : DEMO_TALK_MARKDOWN;
    state.accent = ['cyan', 'emerald', 'amber'].includes(savedAccent) ? savedAccent : 'cyan';

    el.editor.value = state.markdown;
    el.accentSelect.value = state.accent;

    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'presenter') {
      setViewMode('presenter');
    }

    initEvents();
    renderAll(false);
    updateTimers();
    setInterval(updateTimers, 250);

    // Announce presence & sync with any open sibling window
    if (channel) {
      channel.postMessage({ type: 'REQUEST_STATE' });
    }
  }

  init();
})();
