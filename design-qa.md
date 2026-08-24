# Design QA

## Comparison target

- Source visual truth: `/Users/qzt/.codex/generated_images/01a02fb7-fcd0-7080-8b28-5dfb4d0c5aa4/exec-9bd45933-2c5a-473b-8612-44cb4cef6ad7.png`
- Browser-rendered implementation: `/Users/qzt/Developer/agent-opportunity-workspace/research/ui-redesign-2026-08-24/19-implementation-fixed-1440x1024.png`
- Mobile implementation: `/Users/qzt/Developer/agent-opportunity-workspace/research/ui-redesign-2026-08-24/22-mobile-390x843.png`
- State: desktop uses the default `真人国内` quadrant, no quick filters, and the first real opportunity selected. Mobile uses the same initial state.
- Viewport: desktop CSS viewport `1440 x 1024`; mobile CSS viewport `390 x 843`.
- Density normalization: source was `1487 x 1058` and normalized to `1440 x 1024`. The in-app browser raw desktop render surface was `2149 x 1527`; its visible `1440 x 1024` CSS viewport region was cropped from the scaled render surface and normalized to `1440 x 1024`. The mobile render used the same browser-surface normalization to `390 x 843`.

## Full-view comparison evidence

The normalized source and implementation were opened together in one comparison input. Both show the same primary composition: compact header, left 2-by-2 quadrant selector, quick filters, four-row comparison list, selected-row outline, and a two-column evidence panel. The implementation uses the actual verified dataset, so names, dates, evidence text, and default toggle state intentionally differ from the illustrative mock.

## Focused-region comparison evidence

A separate crop was not required after normalization because the full `1440 x 1024` comparison kept header text, table labels, icons, borders, toggles, and detail copy readable. The header, quadrant center, list controls, selected row, and detail action area were each inspected at original image detail. Interaction state was also verified in the browser rather than inferred from the screenshot.

## Comparison history

### Iteration 1 — blocked

- [P2] The list viewport displayed five rows, pushing the evidence panel lower than the source and clipping more of its content above the fold.
  - Fix: reduced the desktop list viewport to four visible rows.
- [P2] The source's central quadrant crosshair and grid-view icon were missing or represented by the wrong icon.
  - Fix: added the closest matching Phosphor `Crosshair` and `SquaresFour` icons; no custom SVG, CSS drawing, emoji, or placeholder asset was used.
- [P2] Mobile header icon buttons lost their accessible names when their visible labels were hidden.
  - Fix: added persistent `aria-label` text and improved dialog focus plus Escape-key closing.
- [P2] Clickable opportunity rows used table roles that obscured their native button semantics.
  - Fix: kept the visual table treatment while exposing each row as a native, labelled button.

### Iteration 2 — passed

Post-fix comparison evidence: `/Users/qzt/Developer/agent-opportunity-workspace/research/ui-redesign-2026-08-24/19-implementation-fixed-1440x1024.png`.

No actionable P0, P1, or P2 differences remain.

## Required fidelity surfaces

- Fonts and typography: Geist with Chinese system fallbacks preserves the modern sans-serif hierarchy, weights, truncation, and compact table density of the source. No broken wrapping was observed.
- Spacing and layout rhythm: header height, 390 px sidebar, quadrant proportions, four-row list, selected-row outline, and evidence-panel position align with the source. Desktop and mobile have no horizontal overflow.
- Colors and visual tokens: white/warm-gray surfaces, cobalt-blue interaction color, dark charcoal text, pale-blue selection, and green evidence/status accents match the selected direction with accessible focus outlines.
- Image quality and asset fidelity: the design contains no photographic or illustrative raster assets. All visible interface icons use the Phosphor icon library and remain sharp at desktop and mobile density.
- Copy and content: all opportunity facts come from the existing 136 verified records. The implementation intentionally does not copy the mock's fictitious opportunity names or imply active filters that are not applied.
- States and interactions: quadrant switching, quick filters, search submission, sorting, row selection, favorite add/filter, guide opening, focus placement, Escape closing, empty-state recovery, and external evidence links are implemented.
- Responsiveness and accessibility: mobile CSS viewport `390 x 843` has no horizontal overflow; touch targets, visible focus, reduced motion, labels, modal semantics, and native button behavior are present.

## Browser verification

- Quadrant switch: `真人国内 32` to `Agent 国外 38` updated title and result count.
- Quick filter: `当前开放` changed Agent 国外 from 38 to 28 results and set `aria-pressed=true`.
- Search: `ClawHunt` returned exactly one real record.
- Sort: selecting `名称排序` produced state value `name`.
- Detail: selecting the ClawHunt row updated the detail heading.
- Favorite: add, badge count, and favorites-only filter all updated correctly.
- Guide: opened as a modal, moved focus to the close button, and closed with Escape.
- Console: no browser warnings or errors were recorded.
- Mobile overflow: document and body scroll widths equal their client widths.

## Follow-up polish

- [P3] The saved-view control in the mock is replaced by a truthful filtering-help action because this static build has no persisted account-level views.
- [P3] Default quick filters remain off so the visible result count always represents the full selected quadrant.

final result: passed
