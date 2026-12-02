# DESIGN.md — 机会坐标（Mineral Stone × Maritime Cobalt Photography Contract）

- **Aesthetic Direction (`gemini-frontend-design` v1.0.0)**: Swiss Architectural Minimalism — pure single-theme **Mineral Stone Light** (`color-scheme: light`), zero dark mode / zero `ThemeToggle`, zero warm beige/terracotta, zero purple, and zero wireframe line-art.
  - **`/` Flagship Showcase (`AI 与线上赚钱实测台`)**: Full-bleed medium-format aerial glacial braided river photography (`glacial-river-dawn.webp` frosted ice tributaries converging into deep cobalt channel) bleeding from `y = 0` behind a top-right translucent frosted mineral-glass navigation dock (`避坑名单` · `远程与接单` · `全部机会库`) and plain-Chinese headline (`AI 与线上赚钱实测台`) + live inspection status line, flowing into ONE serene `960px` single-axis reading column:
    - Band 2 (`--paper`): **最新实测动态** live updatable verification feed (`app/data/live-updates-manual.json` merged with automated `agent-radar.json` scan via `scripts/build-site-data.mjs` -> `public/data/live-updates.json`) with 3-way filter (`全部动态` / `避坑与停服` / `可提现与观望`).
    - Band 3 (`--bg-2`): **精选能直接上手的渠道** 3-way scenario switcher (`AI 直接提现` 8 items · `国内接单` 6 curated · `海外远程` 6 curated) collapsed accordion ledger.
    - Band 4 (`--paper`): Concise 3-row plain-Chinese pitfall contrast (`为什么排除了另外 N 个平台？`) -> Streamlined closing footer (`--bg-2`).
  - **`/radar` & `/opportunities/[id]`**: Plain-Chinese Master-Detail explorer (`全部机会库` · `AI 赚钱实测` / `远程与接单` / `待核实线索`) with jargon-free UI display labels over unchanged underlying filter semantics + `44px` touch targets.
- **Materials & Tokens**:
  - Light Only: `#F8FAFC` / `#F1F5F9` mineral stone · `#0B1320` / `#334155` / `#526277` ink · `#E2E8F0` / `#CBD5E1` hairlines · Maritime Cobalt `#0F4C81` accent · WCAG AA semantic hues (`#157347`, `#A16207`, `#B42318`).
- **Typography & Icons**: 2 font families (`Geist` + `Instrument Serif`), strict 3-size body scale (`18px / 15px / 13px`, zero `< 13px` text anywhere, `tabular-nums` for numbers) + `lucide-react` (`18px / 1.5px` in `24×24px` `.icon-box`).
- **Unified Apple Motion Language (GPU Compositor Only)**:
  - `T1 触感按压` `110ms cubic-bezier(0.2, 0, 0, 1)` · `T2 焦点滑移` `200ms cubic-bezier(0.16, 1, 0.3, 1)` · `T3 抽屉/手势` `300ms cubic-bezier(0.32, 0.72, 0, 1)`
  - `@view-transition`, native `<dialog>` `@starting-style` + `data-closing` exit, 1:1 mobile sheet drag-to-dismiss, `prefers-reduced-motion: reduce` (`120ms` calm fade), and `@media (hover: hover) and (pointer: fine)` gating.
- **Intentionally Left Out**: Wireframe hero art, dashboard radar widgets on `/`, eyebrow kickers, pill badges, nested cards, login/database/in-app payments.
