# GitHub & Lukie Labs Publishing Guide — DeckQuanta

> Personal release runbook by **Lucas Brito Maia & Lukie Labs** ([lukie.com.br](https://lukie.com.br))

## 1. Repository Metadata

- **Repository Name:** `deckquanta`
- **Portfolio Suite Index:** `#013`
- **Short GitHub Description:** `DeckQuanta: Markdown Presentation Deck Engine & BroadcastChannel Presenter Console — free open-source replacement for Pitch Pro ($20/mo) & Gamma ($18/mo). Built by Lucas Brito Maia & Lukie Labs.`
- **Website / Homepage Field:** `https://lukie.com.br/tools/deckquanta`
- **Recommended GitHub Topics:** `presentation-deck`, `markdown-slides`, `broadcast-channel`, `developer-talks`, `lukie-labs`
- **License:** MIT

## 2. Pre-Push Quality Gate

Run all syntax and unit checks from inside `013-deckquanta/`:

```bash
node --check app.js
npm test
```

## 3. Initialize & Push Standalone Repository to GitHub

```bash
git init -b main
git add .
git commit -m "feat: initial release of DeckQuanta v1.0.0 by Lucas Brito Maia & Lukie Labs"
gh repo create deckquanta --public \
  --description "DeckQuanta — Markdown Presentation Deck Engine & BroadcastChannel Presenter Console. Created by Lucas Brito Maia & Lukie Labs." \
  --homepage "https://lukie.com.br/tools/deckquanta" \
  --source=. --remote=origin --push
git tag -a v1.0.0 -m "DeckQuanta v1.0.0"
git push origin v1.0.0
```

## 4. Deploying on Lukie Labs (`lukie.com.br`)

- **Static Route (`/tools/deckquanta/`):** Copy `index.html`, `styles.css`, `app.js`, and `assets/` under `/tools/deckquanta/` on `lukie.com.br`. Note that the top navigation link `← Lukie Labs Hub` automatically resolves to `../index.html`.

