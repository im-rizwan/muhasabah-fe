# Explorations screens, in flow order

Each screen has a picture (`.png`, 2x, 390pt wide) and its source (`.html`). The HTML uses the web reference components (`<x-import component-from-global-scope="Muhasabah.Button" variant="primary">`): read it for exact copy, props, spacing tokens and states. Values like `{{yes}}` come from the `renderVals()` block at the bottom of each file.

| File | What it shows |
|---|---|
| 01-main | iOS · Today (light) |
| 02-return | Android · Welcome back after a gap (dark) |
| 03-reflect | iOS · Evening reflection (light) |
| 04-rhythm | Android · Rhythm (light) |
| 05-child | iOS · Child mode (dark) |
| 06-splash | iOS · Opening (light, dawn) |
| 07-onboarding | Android · Welcome (light) |
| 08-loading | iOS · Today loading (light) |
| 09-abstracts | Abstracts and motion sheet |
| 10-web | Web · Today dashboard (light) |
