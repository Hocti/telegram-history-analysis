# Message Search & Keyword Usage Chart — Design Spec

**Date:** 2026-04-14  
**Status:** Approved

---

## Overview

Two new sections added to the Dashboard below the existing charts:

1. **Message Search** — search by substring, results shown in a paginated table
2. **Keyword Usage Chart** — multi-keyword tag input, line chart of matching message counts over time

Both sections respect the existing `selectedUsers` and date range (`filteredMonths`) filters.

---

## Section 1 — Message Search

### Behaviour

- Text input field at the top of the section. Pressing `Enter` triggers the search.
- Displays result count: e.g. "42 messages found".
- Empty query clears results.

### Filtering logic

Filter `data.messages` where all of:
- `msg.type === "message"` and `msg.from_id` is present
- `selectedUsers.has(msg.from_id)`
- `getMonth(msg.date)` is within `filteredMonths`
- `extractText(msg)` includes the query string (case-insensitive)

### Results table

| Column | Detail |
|--------|--------|
| Datetime | Full ISO datetime from `msg.date`, formatted as `YYYY-MM-DD HH:mm` |
| Author | `msg.from` (display name) |
| Message | Full text via `extractText(msg)`, no truncation |

- Sorted oldest-first.
- Paginated: 50 rows per page, prev/next controls shown below the table.
- Rows styled consistently with the dark theme (`bg-gray-900`, alternating `bg-gray-800/50` rows).

### Component

New file: `src/components/MessageSearchSection.tsx`

Props:
```ts
interface Props {
  messages: TelegramMessage[];       // raw data.messages
  selectedUsers: Set<string>;
  filteredMonths: Set<string>;       // filteredMonthsSet from Dashboard
  users: Map<string, string>;        // userId -> displayName
}
```

---

## Section 2 — Keyword Usage Chart

### Tag input

- Text field with `Enter` to add a keyword tag.
- Each tag displayed as a colored chip (`bg-gray-700`, color dot from `COLORS[]`) with an `×` button to remove.
- Up to 10 tags (cycles through the 10-color `COLORS` array).
- Duplicate tags (same string) are silently ignored.
- Empty state: prompt text "Add a keyword above to see usage over time."

### Keyword syntax (case-insensitive throughout)

| Syntax | Meaning |
|--------|---------|
| `bitcoin` | messages containing "bitcoin" |
| `cpu+gpu` | messages containing "cpu" AND "gpu" |
| `cpu,gpu` | messages containing "cpu" OR "gpu" |
| `cpu+gpu,bitcoin` | (cpu AND gpu) OR bitcoin |

**Parse algorithm:**
1. Split by `,` → array of OR-groups
2. Each OR-group split by `+` → array of AND-terms
3. Match: message text (lowercased) satisfies at least one OR-group where all AND-terms are present

### Chart

- Recharts `LineChart` — one `<Line>` per tag
- X-axis: `groupedMonths` (same periods as all other charts — respects current groupBy setting)
- Y-axis: count of matching messages in that period (across all `selectedUsers`, within `filteredMonths`)
- Legend: tag string label per line
- Tooltip: per-period count per tag
- Consistent dark tooltip style (`#1f2937` bg, `#374151` border)

### Data computation

Per tag, per period:
- Filter `data.messages` by `selectedUsers` + `filteredMonths`
- Group into periods matching `groupedMonths` using `getMonth(msg.date)` + the same `groupKey` logic from Dashboard
- Count messages where text matches the tag expression

Computed with `useMemo` keyed on `[tags, selectedUsers, filteredMonths, groupedMonths]`.

### Component

New file: `src/components/charts/KeywordChart.tsx`

Props:
```ts
interface Props {
  messages: TelegramMessage[];
  selectedUsers: Set<string>;
  filteredMonths: string[];          // ordered filtered month strings
  groupedMonths: string[];           // after groupBy aggregation
  groupBy: GroupBy;
  expanded: boolean;
}
```

---

## Dashboard integration

- `data.messages` already available as `data` prop → pass `data.messages` to both components
- `filteredMonthsSet` already computed → pass to `MessageSearchSection`
- `filteredMonths` and `groupedMonths` already computed → pass to `KeywordChart`
- Wrap `KeywordChart` in `ExpandableSection` (same as other charts)
- `MessageSearchSection` does not need `ExpandableSection` (table, not a chart)
- Order in `<main>`: existing charts → `MessageSearchSection` → `KeywordChart`

---

## Styling

- Consistent with existing sections: `bg-gray-900 rounded-xl p-6`
- Keyword chip: `bg-gray-700 text-white text-sm px-2 py-1 rounded-lg flex items-center gap-1`
- Color dot on chip uses `COLORS[index % COLORS.length]`
- Table header: `text-gray-400 text-xs uppercase`
- Table rows: `border-t border-gray-800`
