# Long Speech Drilldown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an interactive drilldown to the Long Speeches chart so users can click a bar, browse speakers, and read the full message history for each speech episode.

**Architecture:** Extend the data pipeline to carry raw `SpeechSegment` objects (with message IDs and timestamps) alongside the aggregated chart data. A new `LongSpeechDetail` component renders inline below the chart, consuming those segments to show a user-picker and a paginated message viewer.

**Tech Stack:** React 19, TypeScript, Tailwind CSS 3, Recharts 2. No test framework — correctness verified via `pnpm build` (tsc + vite).

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `src/types.ts` | Modify | Export `SpeechSegment`; add `longSpeeches` to `ProcessedData` |
| `src/utils/parseMessages.ts` | Modify | Capture IDs + timestamps in `detectLongSpeeches` |
| `src/utils/analyzeData.ts` | Modify | Pass raw speeches through in returned object |
| `src/components/Dashboard.tsx` | Modify | Compute `filteredSpeeches`; pass new props to chart |
| `src/components/charts/LongSpeechDetail.tsx` | Create | User list + paginated message history |
| `src/components/charts/LongSpeechChart.tsx` | Modify | Click handler + render `LongSpeechDetail` |

---

## Task 1: Export `SpeechSegment` and extend `ProcessedData` in `types.ts`

**Files:**
- Modify: `src/types.ts`

- [ ] **Step 1: Add `SpeechSegment` export and extend `ProcessedData`**

Replace the existing content of `src/types.ts` with:

```typescript
export interface TextEntity {
	type: string;
	text: string;
}

export interface TelegramMessage {
	id: number;
	type: string;
	date: string;
	date_unixtime: string;
	from?: string;
	from_id?: string;
	reply_to_message_id?: number;
	text: string | TextEntity[];
	text_entities?: TextEntity[];
}

export interface TelegramExport {
	name: string;
	type: string;
	id: number;
	messages: TelegramMessage[];
}

export interface UserStats {
	userId: string;
	userName: string;
	messageCount: number;
}

export interface MonthlyUserCount {
	month: string; // "YYYY-MM"
	[userId: string]: number | string;
}

export interface ReplyPair {
	from: string;
	to: string;
	count: number;
}

export interface LongSpeechEntry {
	month: string;
	[userId: string]: number | string;
}

export interface SpeechSegment {
	userId: string;
	userName: string;
	month: string;
	totalChars: number;
	messageCount: number;
	startMsgId: number;
	endMsgId: number;
	startTimestamp: number; // ms epoch
	endTimestamp: number;   // ms epoch
}

export interface ProcessedData {
	users: Map<string, string>; // userId -> userName
	monthlyMessageCounts: MonthlyUserCount[];
	replyMatrix: Map<string, Map<string, number>>; // from -> to -> count (all time)
	// month -> fromUserId -> toUserId -> count
	monthlyReplyMatrix: Map<string, Map<string, Map<string, number>>>;
	longSpeechByMonth: LongSpeechEntry[];
	longSpeeches: SpeechSegment[];
	firstMessageMonth: Map<string, string>; // userId -> first month active
	allMonths: string[];
}
```

- [ ] **Step 2: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build 2>&1 | head -40
```

Expected: TypeScript errors about `longSpeeches` missing from the object returned by `analyzeExport` — that's correct, will be fixed in Task 3.

- [ ] **Step 3: Commit**

```bash
git add src/types.ts
git commit -m "feat: export SpeechSegment and add longSpeeches to ProcessedData"
```

---

## Task 2: Capture message IDs and timestamps in `detectLongSpeeches`

**Files:**
- Modify: `src/utils/parseMessages.ts`

- [ ] **Step 1: Remove local interface, import from types, add new fields to emitted segments**

Replace the entire content of `src/utils/parseMessages.ts` with:

```typescript
import type { TelegramExport, TelegramMessage, SpeechSegment } from "../types";

export function extractText(msg: TelegramMessage): string {
	if (typeof msg.text === "string") return msg.text;
	if (Array.isArray(msg.text)) return msg.text.map((e) => e.text).join("");
	return "";
}

export function isInternetCopy(text: string): boolean {
	// Long message containing Chinese period 。 is likely copied from internet
	return text.length > 50 && text.includes("。");
}

export function getMonth(date: string): string {
	return date.slice(0, 7); // "YYYY-MM"
}

export function parseTelegramExport(raw: unknown): TelegramExport {
	const data = raw as TelegramExport;
	if (!data.messages || !Array.isArray(data.messages)) {
		throw new Error("Invalid Telegram export format: missing messages array");
	}
	return data;
}

// A "long speech" = a user's episode (bounded by 30-min silences) where their
// total chars >= threshold AND they wrote more than all other users combined
// in that same time window.
export const LONG_SPEECH_CHAR_THRESHOLD = 250;
const SILENCE_MS = 30 * 60 * 1000;

function getTimestamp(msg: TelegramMessage): number {
	if (msg.date_unixtime) return parseInt(msg.date_unixtime) * 1000;
	return new Date(msg.date).getTime();
}

export function detectLongSpeeches(messages: TelegramMessage[]): SpeechSegment[] {
	const results: SpeechSegment[] = [];
	const validMsgs = messages.filter((m) => m.type === "message" && m.from_id && m.from);

	// Pre-compute timestamps and char counts once
	const msgTs = validMsgs.map(getTimestamp);
	const msgChars = validMsgs.map((m) => {
		const text = extractText(m);
		return isInternetCopy(text) ? 0 : text.length;
	});

	// Prefix sum over all chars for O(1) range queries
	const prefix = new Array<number>(validMsgs.length + 1).fill(0);
	for (let i = 0; i < validMsgs.length; i++) {
		prefix[i + 1] = prefix[i] + msgChars[i]!;
	}

	// First index with ts >= target (assumes msgTs is sorted)
	function lowerBound(target: number): number {
		let lo = 0,
			hi = validMsgs.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (msgTs[mid]! < target) lo = mid + 1;
			else hi = mid;
		}
		return lo;
	}

	// Last index with ts <= target
	function upperBound(target: number): number {
		let lo = 0,
			hi = validMsgs.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (msgTs[mid]! <= target) lo = mid + 1;
			else hi = mid;
		}
		return lo - 1;
	}

	// Group each user's message indices in original order
	const byUser = new Map<string, number[]>();
	for (let i = 0; i < validMsgs.length; i++) {
		const uid = validMsgs[i]!.from_id!;
		if (!byUser.has(uid)) byUser.set(uid, []);
		byUser.get(uid)!.push(i);
	}

	for (const [userId, indices] of byUser) {
		let epStart = 0;
		for (let i = 1; i <= indices.length; i++) {
			const ended =
				i === indices.length ||
				msgTs[indices[i]!]! - msgTs[indices[i - 1]!]! > SILENCE_MS;

			if (!ended) continue;

			const firstIdx = indices[epStart]!;
			const lastIdx = indices[i - 1]!;
			const epLen = i - epStart;

			let userChars = 0;
			for (let k = epStart; k < i; k++) userChars += msgChars[indices[k]!]!;

			epStart = i;

			if (userChars < LONG_SPEECH_CHAR_THRESHOLD) continue;

			// Total chars in window via prefix sum + binary search
			const lo = lowerBound(msgTs[firstIdx]!);
			const hi = upperBound(msgTs[lastIdx]!);
			const totalInWindow = hi >= lo ? prefix[hi + 1]! - prefix[lo]! : 0;

			if (userChars > totalInWindow - userChars) {
				results.push({
					userId,
					userName: validMsgs[firstIdx]!.from!,
					month: getMonth(validMsgs[firstIdx]!.date),
					totalChars: userChars,
					messageCount: epLen,
					startMsgId: validMsgs[firstIdx]!.id,
					endMsgId: validMsgs[lastIdx]!.id,
					startTimestamp: msgTs[firstIdx]!,
					endTimestamp: msgTs[lastIdx]!,
				});
			}
		}
	}

	return results;
}
```

- [ ] **Step 2: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build 2>&1 | head -40
```

Expected: Same `longSpeeches` missing error as before (not fixed yet).

- [ ] **Step 3: Commit**

```bash
git add src/utils/parseMessages.ts
git commit -m "feat: capture startMsgId, endMsgId, startTimestamp, endTimestamp in SpeechSegment"
```

---

## Task 3: Pass raw speeches through `analyzeExport`

**Files:**
- Modify: `src/utils/analyzeData.ts`

- [ ] **Step 1: Add `longSpeeches` to the returned object**

In `src/utils/analyzeData.ts`, find the return statement at the bottom. Replace it with:

```typescript
	return {
		users,
		monthlyMessageCounts,
		replyMatrix: replyMap,
		monthlyReplyMatrix: monthlyReplyMap,
		longSpeechByMonth,
		longSpeeches: speeches,
		firstMessageMonth,
		allMonths,
	};
```

The `speeches` variable already exists (line 78: `const speeches = detectLongSpeeches(validMessages)`).

- [ ] **Step 2: Verify build passes cleanly**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build 2>&1 | head -40
```

Expected: Build succeeds with no TypeScript errors.

- [ ] **Step 3: Commit**

```bash
git add src/utils/analyzeData.ts
git commit -m "feat: expose longSpeeches in ProcessedData"
```

---

## Task 4: Wire new props in `Dashboard.tsx`

**Files:**
- Modify: `src/components/Dashboard.tsx`

- [ ] **Step 1: Add `filteredSpeeches` memo**

In `Dashboard.tsx`, after the `filteredLongSpeech` memo (around line 240), add:

```typescript
	const filteredSpeeches = useMemo(
		() =>
			dateRange
				? stats.longSpeeches.filter((s) => filteredMonthsSet.has(s.month))
				: stats.longSpeeches,
		[stats.longSpeeches, filteredMonthsSet, dateRange],
	);
```

- [ ] **Step 2: Pass new props to `LongSpeechChart`**

Find the `<LongSpeechChart` usage inside the `ExpandableSection` (around line 537). Replace it with:

```tsx
				<LongSpeechChart
					data={groupedLongSpeech}
					users={stats.users}
					hiddenUsers={hiddenUsers}
					expanded={expanded}
					speeches={filteredSpeeches}
					allMessages={data.messages}
					groupBy={groupBy}
				/>
```

- [ ] **Step 3: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build 2>&1 | head -40
```

Expected: TypeScript errors because `LongSpeechChart` doesn't accept the new props yet — expected, fixed in Task 6.

- [ ] **Step 4: Commit**

```bash
git add src/components/Dashboard.tsx
git commit -m "feat: compute filteredSpeeches and wire into LongSpeechChart"
```

---

## Task 5: Create `LongSpeechDetail` component

**Files:**
- Create: `src/components/charts/LongSpeechDetail.tsx`

- [ ] **Step 1: Create the file**

Create `src/components/charts/LongSpeechDetail.tsx` with this content:

```typescript
import { useState, useMemo } from "react";
import type { SpeechSegment, TelegramMessage } from "../../types";
import { extractText } from "../../utils/parseMessages";

interface Props {
	period: string;
	speeches: SpeechSegment[];
	allMessages: TelegramMessage[];
	users: Map<string, string>;
	onClose: () => void;
}

function getMsgTimestamp(m: TelegramMessage): number {
	return m.date_unixtime
		? parseInt(m.date_unixtime) * 1000
		: new Date(m.date).getTime();
}

export function LongSpeechDetail({ period, speeches, allMessages, users, onClose }: Props) {
	const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
	const [speechIdx, setSpeechIdx] = useState(0);

	// Group speeches by userId
	const byUser = useMemo(() => {
		const map = new Map<string, SpeechSegment[]>();
		for (const s of speeches) {
			if (!map.has(s.userId)) map.set(s.userId, []);
			map.get(s.userId)!.push(s);
		}
		return map;
	}, [speeches]);

	// Selected user's speeches sorted chronologically
	const userSpeeches = useMemo(() => {
		if (!selectedUserId) return [];
		return (byUser.get(selectedUserId) ?? [])
			.slice()
			.sort((a, b) => a.startTimestamp - b.startTimestamp);
	}, [selectedUserId, byUser]);

	function selectUser(uid: string) {
		if (selectedUserId === uid) {
			setSelectedUserId(null);
		} else {
			setSelectedUserId(uid);
			setSpeechIdx(0);
		}
	}

	const speech = userSpeeches[speechIdx];

	// All messages within the speech's time range
	const rangeMessages = useMemo(() => {
		if (!speech) return [];
		return allMessages.filter((m) => {
			if (m.type !== "message") return false;
			const ts = getMsgTimestamp(m);
			return ts >= speech.startTimestamp && ts <= speech.endTimestamp;
		});
	}, [speech, allMessages]);

	return (
		<div className="border-t border-gray-700 mt-4 pt-4">
			{/* Header */}
			<div className="flex items-center justify-between mb-3">
				<h3 className="text-sm font-semibold text-gray-300">
					Long Speeches — {period}
				</h3>
				<button
					onClick={onClose}
					className="text-gray-500 hover:text-white text-xs transition-colors"
				>
					✕ Close
				</button>
			</div>

			{/* User list */}
			<div className="flex flex-wrap gap-2 mb-4">
				{Array.from(byUser.entries()).map(([uid, segs]) => {
					const name = users.get(uid) ?? uid;
					const selected = selectedUserId === uid;
					return (
						<button
							key={uid}
							onClick={() => selectUser(uid)}
							className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
								selected
									? "border-transparent bg-blue-700 text-white"
									: "border-gray-700 bg-gray-800 text-gray-400 hover:text-white"
							}`}
						>
							{name} ({segs.length})
						</button>
					);
				})}
			</div>

			{/* Speech pager + message history */}
			{selectedUserId && userSpeeches.length > 0 && (
				<div>
					{/* Pager */}
					<div className="flex items-center gap-3 mb-3">
						<span className="text-gray-400 text-sm">
							Speech {speechIdx + 1} / {userSpeeches.length}
						</span>
						<button
							disabled={speechIdx === 0}
							onClick={() => setSpeechIdx((i) => i - 1)}
							className="px-3 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 rounded text-sm text-gray-300 transition-colors"
						>
							← Prev
						</button>
						<button
							disabled={speechIdx === userSpeeches.length - 1}
							onClick={() => setSpeechIdx((i) => i + 1)}
							className="px-3 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 rounded text-sm text-gray-300 transition-colors"
						>
							Next →
						</button>
						{speech && (
							<span className="text-gray-600 text-xs ml-1">
								{new Date(speech.startTimestamp).toLocaleDateString()} ·{" "}
								{speech.messageCount} msg · {speech.totalChars} chars
							</span>
						)}
					</div>

					{/* Messages */}
					<div className="space-y-1 max-h-96 overflow-y-auto pr-1">
						{rangeMessages.map((m) => {
							const isspeaker = m.from_id === selectedUserId;
							const ts = getMsgTimestamp(m);
							const time = new Date(ts).toLocaleTimeString([], {
								hour: "2-digit",
								minute: "2-digit",
							});
							const text = extractText(m);
							return (
								<div
									key={m.id}
									className={`px-3 py-1.5 rounded text-sm ${
										isspeaker ? "bg-blue-900/40" : "bg-gray-800/60"
									}`}
								>
									<span
										className={`font-semibold mr-2 ${
											isspeaker ? "text-blue-300" : "text-gray-400"
										}`}
									>
										{m.from ?? "Unknown"}
									</span>
									<span className="text-gray-500 text-xs mr-2 font-mono">
										{time}
									</span>
									<span className="text-gray-200">{text}</span>
								</div>
							);
						})}
						{rangeMessages.length === 0 && (
							<p className="text-gray-600 text-sm">
								No messages found in this range.
							</p>
						)}
					</div>
				</div>
			)}
		</div>
	);
}
```

- [ ] **Step 2: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build 2>&1 | head -40
```

Expected: Still the existing prop errors from Task 4 — the new file itself should be clean.

- [ ] **Step 3: Commit**

```bash
git add src/components/charts/LongSpeechDetail.tsx
git commit -m "feat: add LongSpeechDetail component"
```

---

## Task 6: Update `LongSpeechChart` with click handler and detail panel

**Files:**
- Modify: `src/components/charts/LongSpeechChart.tsx`

- [ ] **Step 1: Replace file content**

Replace the entire content of `src/components/charts/LongSpeechChart.tsx` with:

```typescript
import { useState, useMemo } from "react";
import {
	BarChart,
	Bar,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
} from "recharts";
import { LONG_SPEECH_CHAR_THRESHOLD } from "../../utils/parseMessages";
import { groupKey } from "../../utils/groupBy";
import type { LongSpeechEntry, SpeechSegment, TelegramMessage } from "../../types";
import type { GroupBy } from "../../utils/groupBy";
import { SortedTooltip, useLegendToggle } from "./shared";
import { LongSpeechDetail } from "./LongSpeechDetail";

const COLORS = [
	"#60a5fa",
	"#34d399",
	"#f87171",
	"#fbbf24",
	"#a78bfa",
	"#fb923c",
	"#38bdf8",
	"#4ade80",
	"#f472b6",
	"#e879f9",
];

interface Props {
	data: LongSpeechEntry[];
	users: Map<string, string>;
	hiddenUsers?: Set<string>;
	expanded?: boolean;
	speeches?: SpeechSegment[];
	allMessages?: TelegramMessage[];
	groupBy?: GroupBy;
}

export function LongSpeechChart({ data, users, hiddenUsers, expanded, speeches, allMessages, groupBy }: Props) {
	const userIds = Array.from(users.keys());
	const activeUserIds = userIds.filter((uid) => data.some((d) => (d[uid] as number) > 0));
	const { hidden, legendFormatter, legendClick } = useLegendToggle(hiddenUsers);

	const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);

	function handleBarClick(chartData: { activeLabel?: string }) {
		const label = chartData.activeLabel ?? null;
		setSelectedPeriod((prev) => (prev === label ? null : label));
	}

	const periodSpeeches = useMemo(() => {
		if (!selectedPeriod || !speeches) return [];
		const by = groupBy ?? "month";
		return speeches.filter(
			(s) => groupKey(s.month, by) === selectedPeriod,
		);
	}, [selectedPeriod, speeches, groupBy]);

	if (activeUserIds.length === 0) {
		return (
			<div className="bg-gray-900 rounded-xl p-6">
				<h2 className="text-lg font-semibold text-white mb-2">Long Speeches per Month</h2>
				<p className="text-gray-500 text-sm">No long speeches detected in this dataset.</p>
			</div>
		);
	}

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			<h2 className="text-lg font-semibold text-white mb-1">Long Speeches per Month</h2>
			<p className="text-gray-500 text-sm mb-4 flex-shrink-0">
				A "long speech" is 3+ consecutive messages from one user with ≥{LONG_SPEECH_CHAR_THRESHOLD}{" "}
				chars total, with at most 1 reply in between. Internet copies (long text with 。) are
				excluded. Click a bar to explore.
			</p>
			<div className={expanded ? "flex-1 min-h-0" : ""}>
				<ResponsiveContainer width="100%" height={expanded ? "100%" : 360}>
					<BarChart
						data={data}
						margin={{ top: 5, right: 20, left: 0, bottom: 60 }}
						onClick={handleBarClick}
						style={{ cursor: "pointer" }}
					>
						<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
						<XAxis
							dataKey="month"
							stroke="#9ca3af"
							tick={{ fontSize: 11 }}
							angle={-45}
							textAnchor="end"
							interval="preserveStartEnd"
						/>
						<YAxis stroke="#9ca3af" tick={{ fontSize: 11 }} allowDecimals={false} />
						<Tooltip
							content={(props) => (
								<SortedTooltip
									active={props.active}
									payload={props.payload as Parameters<typeof SortedTooltip>[0]["payload"]}
									label={props.label as string}
									nameMap={users}
								/>
							)}
						/>
						<Legend
							formatter={(value) => legendFormatter(value, users)}
							onClick={legendClick}
							wrapperStyle={{ paddingTop: 16, cursor: "pointer" }}
						/>
						{activeUserIds.map((uid, i) => (
							<Bar
								key={uid}
								dataKey={uid}
								fill={COLORS[i % COLORS.length]}
								hide={hidden.has(uid)}
							/>
						))}
					</BarChart>
				</ResponsiveContainer>
			</div>

			{selectedPeriod && speeches && allMessages && (
				<LongSpeechDetail
					period={selectedPeriod}
					speeches={periodSpeeches}
					allMessages={allMessages}
					users={users}
					onClose={() => setSelectedPeriod(null)}
				/>
			)}
		</div>
	);
}
```

- [ ] **Step 2: Verify build passes cleanly**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build 2>&1
```

Expected: Exit 0, no TypeScript errors, no lint errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/charts/LongSpeechChart.tsx
git commit -m "feat: add click-to-drilldown to LongSpeechChart"
```

---

## Self-Review Checklist

- [x] **Spec §1 (SpeechSegment with startMsgId/endMsgId/timestamps)** → Task 1 + Task 2
- [x] **Spec §1 (longSpeeches in ProcessedData)** → Task 1 + Task 3
- [x] **Spec §2 (filteredSpeeches in Dashboard)** → Task 4
- [x] **Spec §3 (bar click toggles selectedPeriod, filters speeches by groupKey)** → Task 6
- [x] **Spec §4 (user list with counts, click to select)** → Task 5
- [x] **Spec §4 (pager: Speech N/Total, Prev/Next)** → Task 5
- [x] **Spec §4 (messages filtered by timestamp range, speaker highlighted)** → Task 5
- [x] **Spec §5 (styling: border-t separator, pill buttons, bg-blue-900/40 highlight)** → Task 5
- [x] **Type consistency**: `SpeechSegment` defined once in `types.ts`, imported in all other files. `groupKey` signature matches `groupBy.ts`. `LongSpeechDetail` props match usage in Task 6.
- [x] **groupBy="all" edge case**: `groupKey(month, "all")` returns `"All"`. The bar's `activeLabel` will also be `"All"`, so the filter works correctly.
