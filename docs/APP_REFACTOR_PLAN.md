# App.tsx Refactor Plan (plan only — no refactor in this phase)

`src/App.tsx` is a ~large monolith (shell + all screens + admin). It works
and is heavily check-covered, but it is the main maintainability and
bundle risk (main chunk ~1.07 MB / 294 kB gzip). Refactor incrementally;
never big-bang.

## Principles

- One screen/module per commit; `npm run check` + tsc + build green
  before and after each step; deploy between steps.
- Move code verbatim first (no behaviour change), tidy second.
- Shared state stays in a single store/context; screens receive props
  until a state library is justified (it currently is not).
- Keep the check.mjs static assertions updated as strings move files —
  they are the regression net for UI copy/security wording.

## Extraction order (lowest risk first)

1. **Pure helpers already separable**: formatters, date/money utils →
   `src/lib/format.ts` (some already in logic.ts).
2. **Static screens**: Help/FAQ, About, Terms/Privacy → `src/screens/`.
3. **Money tools**: EMI calculator, reward calculator, expiry timeline.
4. **Wallet**: gift cards/coupons list + detail + reveal flows.
5. **Offers**: list, filters, offer card, saved offers, detail sheet.
6. **Cards**: my cards, add-card flow, card detail, design preview.
7. **Dashboard + Command Centre widgets** (depends on many selectors —
   extract selectors to `src/lib/selectors.ts` first).
8. **Finder / Smart Payment** UI (engine already in `src/lib/finder.ts`).
9. **Admin**: catalogue, verification queue, Research Centre (largest,
   least user-facing — last, and lazy-loaded).
10. **Shell**: sidebar/bottom nav/header/command palette → `src/shell/`.

## Code-splitting

- `React.lazy` per route-level screen once extracted; admin + charts
  first (biggest wins). Landing already split.
- Target: initial JS < 400 kB gzip; measure with build output each step.

## Risk controls

- No refactor during offer-refresh or migration weeks.
- Each extraction keeps component names/props identical; screenshot the
  screen before/after (owner device) for visual parity.
- Rollback = revert single commit; extractions must not touch data
  shapes, sync mapping, or catalogue in the same commit.
- Stop condition: if checks need weakening to pass, the step is wrong.
