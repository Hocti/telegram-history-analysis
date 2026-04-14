# Long Speech Drilldown — Design Spec

**Date:** 2026-04-14  
**Status:** Approved

---

## Overview

Add an interactive drilldown to the "Long Speeches per Month" chart.  
Clicking a bar reveals a detail panel inside the same card that lets the user explore which users spoke, and read the full message history for each speech episode.

---

## 1. Data Layer

### 1.1 `SpeechSegment` (move from `parseMessages.ts` to `types.ts`, export)

```typescript
export interface SpeechSegment {
    userId: string;
    userName: string;
    month: string;          // "YYYY-MM" of the speech's first message
    totalChars: number;
    messageCount: number;
    startMsgId: number;     // Telegram message ID of first message in episode
    endMsgId: number;       // Telegram message ID of last message in episode
    startTimestamp: number; // ms epoch
    endTimestamp: number;   // ms epoch
}
```

### 1.2 `ProcessedData` (in `types.ts`)

Add one field:

```typescript
longSpeeches: SpeechSegment[];   // raw, un-aggregated list
```

### 1.3 `parseMessages.ts` — `detectLongSpeeches`

When emitting a segment, capture:

- `startMsgId = validMsgs[firstIdx].id`
- `endMsgId   = validMsgs[lastIdx].id`
- `startTimestamp = msgTs[firstIdx]`
- `endTimestamp   = msgTs[lastIdx]`

Remove the local `SpeechSegment` interface; import it from `types.ts`.

### 1.4 `analyzeData.ts`

Include `longSpeeches: speeches` in the returned `ProcessedData` object.

---

## 2. Dashboard Wiring

`Dashboard.tsx` computes `filteredSpeeches`:

```typescript
const filteredSpeeches = useMemo(
    () => dateRange
        ? stats.longSpeeches.filter(s => filteredMonthsSet.has(s.month))
        : stats.longSpeeches,
    [stats.longSpeeches, filteredMonthsSet, dateRange],
);
```

Pass to `LongSpeechChart`:

```tsx
<LongSpeechChart
    data={groupedLongSpeech}
    users={stats.users}
    hiddenUsers={hiddenUsers}
    expanded={expanded}
    speeches={filteredSpeeches}       // new
    allMessages={data.messages}       // new
    groupBy={groupBy}                 // new
/>
```

---

## 3. `LongSpeechChart` Changes

### 3.1 New props

```typescript
speeches?: SpeechSegment[];
allMessages?: TelegramMessage[];
groupBy?: GroupBy;
```

### 3.2 Click handling

```typescript
const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);

function handleBarClick(barData: { activeLabel?: string }) {
    const label = barData.activeLabel ?? null;
    setSelectedPeriod(prev => prev === label ? null : label); // toggle
}
```

Add `onClick={handleBarClick}` to `<BarChart>`.

### 3.3 Period-filtered speeches

```typescript
const periodSpeeches = useMemo(() => {
    if (!selectedPeriod || !speeches) return [];
    return speeches.filter(s =>
        groupKey(s.month, groupBy ?? "month") === selectedPeriod
    );
}, [selectedPeriod, speeches, groupBy]);
```

### 3.4 Detail panel

Rendered inside the card, below the chart, when `selectedPeriod` is set:

```tsx
{selectedPeriod && speeches && allMessages && (
    <LongSpeechDetail
        period={selectedPeriod}
        speeches={periodSpeeches}
        allMessages={allMessages}
        users={users}
        onClose={() => setSelectedPeriod(null)}
    />
)}
```

---

## 4. `LongSpeechDetail` Component (new file)

**Location:** `src/components/charts/LongSpeechDetail.tsx`

### 4.1 Props

```typescript
interface Props {
    period: string;
    speeches: SpeechSegment[];
    allMessages: TelegramMessage[];
    users: Map<string, string>;
    onClose: () => void;
}
```

### 4.2 Internal state

```typescript
const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
const [speechIdx, setSpeechIdx] = useState(0);
```

Reset `speechIdx` to `0` whenever `selectedUserId` changes.

### 4.3 User list (Section A)

Group `speeches` by `userId`, compute count per user. Render one button per user:

```
[Alice (3)]  [Bob (1)]  [Carol (2)]
```

Clicking a user toggles selection (click again → deselect, hide Section B).

### 4.4 Speech pager (Section B — shown when a user is selected)

Filter speeches for `selectedUserId`, sort by `startTimestamp`.  
Pager shows: `Speech N / Total   [< Prev]  [Next >]`

Current speech = `userSpeeches[speechIdx]`.

### 4.5 Message history

Filter `allMessages` by timestamp:

```typescript
const msgs = allMessages.filter(m => {
    const ts = m.date_unixtime
        ? parseInt(m.date_unixtime) * 1000
        : new Date(m.date).getTime();
    return ts >= speech.startTimestamp && ts <= speech.endTimestamp;
});
```

Render each message as a row:
- Sender name (bold if `msg.from_id === selectedUserId`)
- Timestamp (HH:MM)
- Message text

The selected user's messages get a distinct background (e.g. `bg-blue-900/40`).

The history is scrollable; it is **not** paginated — the full episode is shown on one page.

---

## 5. Styling Notes

- Detail panel sits inside the existing `bg-gray-900` card, separated by a `border-t border-gray-700 mt-4 pt-4`.
- User buttons: same pill style as the Members filter in Dashboard.
- Message rows: `text-sm`, `font-mono` timestamps, text wraps naturally.
- Pager buttons: `bg-gray-800 hover:bg-gray-700 rounded px-3 py-1`.

---

## 6. Files Changed

| File | Change |
|---|---|
| `src/types.ts` | Export `SpeechSegment`; add `longSpeeches` to `ProcessedData` |
| `src/utils/parseMessages.ts` | Capture IDs + timestamps in `detectLongSpeeches`; remove local interface |
| `src/utils/analyzeData.ts` | Pass `longSpeeches` through to returned object |
| `src/components/Dashboard.tsx` | Compute `filteredSpeeches`; pass new props to `LongSpeechChart` |
| `src/components/charts/LongSpeechChart.tsx` | Click handler, `selectedPeriod` state, render `LongSpeechDetail` |
| `src/components/charts/LongSpeechDetail.tsx` | **New** — detail panel component |
