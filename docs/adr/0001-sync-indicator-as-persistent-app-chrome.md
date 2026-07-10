# ADR 0001: Sync Indicator as Persistent App Chrome

## Status

Accepted

## Context

The sync progress bar and completion summary were rendered inline in the main content area, duplicated across four view paths (home, today's articles, today's brief, source detail). This caused several problems:

- **Layout shift** — content jumped when the indicator appeared or disappeared.
- **Code duplication** — the same JSX was repeated in four places in `App.tsx`.
- **Poor cross-view awareness** — starting a sync on one page and navigating away meant losing visibility of progress.
- **No resting state** — when no sync was active, there was no persistent indication of the app's sync health.

## Decision

Relocate the sync indicator from the main content area into the app chrome:

- **Desktop**: A reserved slot in the sidebar, positioned above the navigation links and below the brand. Always occupies its space to prevent layout shift. Three states: idle (last sync time + sync button), active (progress bar + label + cancel), complete (result summary, dismissible).
- **Mobile**: A floating pill anchored to the bottom of the viewport, supplemented by idle/complete state in the slide-out sidebar drawer.

The indicator consolidates the previously separate progress bar and completion status banner into a single component with collapsed/expanded display modes.

The sync trigger is unified: a single "Sync" button always runs the headline sync job, which internally chains feed sync → briefing generation. Per-source sync remains independent and does not trigger briefing generation.

## Alternatives Considered

1. **Corner toast/popup** — Minimal footprint, but easy to miss and unconventional for persistent app state.
2. **Sticky top banner** — Highly visible but reintroduces layout shift.
3. **Keep inline, but lift to a single render** — Would still shift content and doesn't solve the cross-view awareness problem.

## Consequences

- The sidebar gains a reserved sync slot, slightly reducing available vertical space for navigation.
- The frontend code consolidates four duplicate render sites into one.
- The backend pipeline is unchanged — the headline sync job already chains feed sync and briefing generation.
- Mobile requires coordinating two surfaces (floating pill + drawer) to cover all three states.
