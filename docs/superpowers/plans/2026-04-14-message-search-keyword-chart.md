# Message Search & Keyword Usage Chart Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a message search table and a multi-keyword usage line chart to the Dashboard, both respecting the existing member and date range filters.

**Architecture:** Extract shared `GroupBy`/`groupKey` to a utility, add two new components (`MessageSearchSection`, `KeywordChart`), and wire them into `Dashboard.tsx` below the existing charts.

**Tech Stack:** React 19, TypeScript, Recharts 2, Tailwind CSS 3, pnpm/Vite

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `src/utils/groupBy.ts` | `GroupBy` type + `groupKey` function (shared) |
| Modify | `src/components/Dashboard.tsx` | Import from new util, pass props to new sections |
| Create | `src/components/MessageSearchSection.tsx` | Search input + paginated results table |
| Create | `src/components/charts/KeywordChart.tsx` | Tag input + Recharts line chart |

---

## Task 1: Extract GroupBy utility

`GroupBy` and `groupKey` are currently defined inside `Dashboard.tsx` but `KeywordChart` needs them too. Move them to a shared file.

**Files:**
- Create: `src/utils/groupBy.ts`
- Modify: `src/components/Dashboard.tsx`

- [ ] **Step 1: Create `src/utils/groupBy.ts`**

```ts
export type GroupBy = "month" | "quarter" | "year" | "all";

export function groupKey(month: string, by: GroupBy): string {
	if (by === "all") return "All";
	const [year, m] = month.split("-");
	if (by === "year") return year!;
	const q = Math.ceil(parseInt(m!) / 3);
	return `${year} Q${q}`;
}
```

- [ ] **Step 2: Update imports in `src/components/Dashboard.tsx`**

Remove the local `GroupBy` type and `groupKey` / `aggregateEntries` / `aggregateMonths` function definitions and replace the top of the file's type section with an import:

```ts
import { type GroupBy, groupKey } from "../utils/groupBy";
```

The `type GroupBy = ...` line and the `groupKey` function body that are currently in Dashboard.tsx should be deleted. `aggregateEntries` and `aggregateMonths` reference `groupKey` — they stay in Dashboard but now call the imported function.

- [ ] **Step 3: Verify build passes**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build
```

Expected: no TypeScript errors, build succeeds.

- [ ] **Step 4: Commit**

```bash
git add src/utils/groupBy.ts src/components/Dashboard.tsx
git commit -m "refactor: extract GroupBy and groupKey to shared utility"
```

---

## Task 2: MessageSearchSection component

**Files:**
- Create: `src/components/MessageSearchSection.tsx`

- [ ] **Step 1: Create `src/components/MessageSearchSection.tsx`**

```tsx
import { useState, useMemo } from "react";
import type { TelegramMessage } from "../types";
import { extractText, getMonth } from "../utils/parseMessages";

const PAGE_SIZE = 50;

interface Props {
	messages: TelegramMessage[];
	selectedUsers: Set<string>;
	filteredMonthsSet: Set<string>;
	users: Map<string, string>;
}

function formatDate(date: string): string {
	// date is ISO like "2017-06-15T10:21:10" — trim to "2017-06-15 10:21"
	return date.slice(0, 16).replace("T", " ");
}

export function MessageSearchSection({ messages, selectedUsers, filteredMonthsSet, users }: Props) {
	const [inputValue, setInputValue] = useState("");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(0);

	function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
		if (e.key === "Enter") {
			setQuery(inputValue.trim());
			setPage(0);
		}
	}

	const results = useMemo(() => {
		if (!query) return [];
		const lower = query.toLowerCase();
		return messages.filter((m) => {
			if (m.type !== "message" || !m.from_id) return false;
			if (!selectedUsers.has(m.from_id)) return false;
			if (!filteredMonthsSet.has(getMonth(m.date))) return false;
			return extractText(m).toLowerCase().includes(lower);
		});
	}, [messages, selectedUsers, filteredMonthsSet, query]);

	const totalPages = Math.ceil(results.length / PAGE_SIZE);
	const pageSlice = results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

	return (
		<div className="bg-gray-900 rounded-xl p-6">
			<h2 className="text-lg font-semibold text-white mb-4">Message Search</h2>

			<input
				type="text"
				value={inputValue}
				onChange={(e) => setInputValue(e.target.value)}
				onKeyDown={handleKeyDown}
				placeholder="Search messages… (press Enter)"
				className="w-full bg-gray-800 border border-gray-700 text-gray-200 text-sm rounded-lg px-4 py-2 focus:outline-none focus:border-blue-500 placeholder-gray-500"
			/>

			{query && (
				<p className="text-gray-400 text-sm mt-3">
					{results.length === 0
						? "No messages found."
						: `${results.length.toLocaleString()} message${results.length !== 1 ? "s" : ""} found`}
				</p>
			)}

			{results.length > 0 && (
				<>
					<div className="mt-3 overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="text-gray-400 text-xs uppercase text-left">
									<th className="pb-2 pr-4 whitespace-nowrap font-medium">Datetime</th>
									<th className="pb-2 pr-4 whitespace-nowrap font-medium">Author</th>
									<th className="pb-2 font-medium">Message</th>
								</tr>
							</thead>
							<tbody>
								{pageSlice.map((m) => (
									<tr key={m.id} className="border-t border-gray-800">
										<td className="py-2 pr-4 text-gray-400 whitespace-nowrap align-top">
											{formatDate(m.date)}
										</td>
										<td className="py-2 pr-4 text-gray-300 whitespace-nowrap align-top">
											{users.get(m.from_id!) ?? m.from ?? m.from_id}
										</td>
										<td className="py-2 text-gray-200 break-words align-top">
											{extractText(m)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>

					{totalPages > 1 && (
						<div className="flex items-center justify-between mt-4">
							<button
								onClick={() => setPage((p) => Math.max(0, p - 1))}
								disabled={page === 0}
								className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors disabled:opacity-40"
							>
								← Prev
							</button>
							<span className="text-gray-400 text-sm">
								Page {page + 1} of {totalPages}
							</span>
							<button
								onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
								disabled={page === totalPages - 1}
								className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors disabled:opacity-40"
							>
								Next →
							</button>
						</div>
					)}
				</>
			)}
		</div>
	);
}
```

- [ ] **Step 2: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build
```

Expected: no TypeScript errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/MessageSearchSection.tsx
git commit -m "feat: add MessageSearchSection component"
```

---

## Task 3: KeywordChart component

**Files:**
- Create: `src/components/charts/KeywordChart.tsx`

- [ ] **Step 1: Create `src/components/charts/KeywordChart.tsx`**

```tsx
import { useState, useMemo } from "react";
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
} from "recharts";
import type { TelegramMessage } from "../../types";
import { extractText, getMonth } from "../../utils/parseMessages";
import { type GroupBy, groupKey } from "../../utils/groupBy";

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

const MAX_TAGS = 10;

interface Props {
	messages: TelegramMessage[];
	selectedUsers: Set<string>;
	filteredMonths: string[];   // ordered raw "YYYY-MM" strings after date filter
	groupedMonths: string[];    // periods after groupBy aggregation
	groupBy: GroupBy;
	expanded?: boolean;
}

/** Parse a tag expression and test a lowercased message text against it.
 *  Syntax: comma = OR, plus = AND within a group.
 *  e.g. "cpu+gpu,bitcoin" → (cpu AND gpu) OR bitcoin
 */
function matchesTag(lowerText: string, tag: string): boolean {
	return tag.split(",").some((group) =>
		group.split("+").every((term) => lowerText.includes(term.trim().toLowerCase())),
	);
}

interface TooltipPayloadItem {
	dataKey: string;
	name: string;
	value: number;
	color: string;
}

function KeywordTooltip({
	active,
	payload,
	label,
}: {
	active?: boolean;
	payload?: TooltipPayloadItem[];
	label?: string;
}) {
	if (!active || !payload?.length) return null;
	const sorted = [...payload].filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
	if (sorted.length === 0) return null;
	return (
		<div
			style={{
				backgroundColor: "#1f2937",
				border: "1px solid #374151",
				borderRadius: 8,
				padding: "8px 12px",
				fontSize: 12,
			}}
		>
			<p style={{ color: "#f9fafb", marginBottom: 6, fontWeight: 600 }}>{label}</p>
			{sorted.map((item) => (
				<div
					key={item.dataKey}
					style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}
				>
					<span
						style={{
							width: 8,
							height: 8,
							borderRadius: "50%",
							backgroundColor: item.color,
							flexShrink: 0,
						}}
					/>
					<span style={{ color: "#9ca3af", flex: 1 }}>{item.name}</span>
					<span style={{ color: "#f9fafb", paddingLeft: 16, fontWeight: 500 }}>
						{item.value}
					</span>
				</div>
			))}
		</div>
	);
}

export function KeywordChart({
	messages,
	selectedUsers,
	filteredMonths,
	groupedMonths,
	groupBy,
	expanded,
}: Props) {
	const [inputValue, setInputValue] = useState("");
	const [tags, setTags] = useState<string[]>([]);

	function addTag() {
		const trimmed = inputValue.trim();
		if (!trimmed || tags.includes(trimmed) || tags.length >= MAX_TAGS) return;
		setTags((prev) => [...prev, trimmed]);
		setInputValue("");
	}

	function removeTag(tag: string) {
		setTags((prev) => prev.filter((t) => t !== tag));
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
		if (e.key === "Enter") addTag();
	}

	// Pre-filter messages once: selectedUsers + filteredMonths
	const filteredMonthsSet = useMemo(() => new Set(filteredMonths), [filteredMonths]);

	const eligibleMessages = useMemo(
		() =>
			messages.filter(
				(m) =>
					m.type === "message" &&
					m.from_id &&
					selectedUsers.has(m.from_id) &&
					filteredMonthsSet.has(getMonth(m.date)),
			),
		[messages, selectedUsers, filteredMonthsSet],
	);

	// Group eligible messages by period
	const byPeriod = useMemo(() => {
		const map = new Map<string, TelegramMessage[]>();
		for (const m of eligibleMessages) {
			const month = getMonth(m.date);
			const period = groupBy === "month" ? month : groupKey(month, groupBy);
			if (!map.has(period)) map.set(period, []);
			map.get(period)!.push(m);
		}
		return map;
	}, [eligibleMessages, groupBy]);

	// Build chart data: one row per period, one key per tag
	const chartData = useMemo(() => {
		return groupedMonths.map((period) => {
			const msgs = byPeriod.get(period) ?? [];
			const entry: Record<string, number | string> = { period };
			for (const tag of tags) {
				const lowerTexts = msgs.map((m) => extractText(m).toLowerCase());
				entry[tag] = lowerTexts.filter((t) => matchesTag(t, tag)).length;
			}
			return entry;
		});
	}, [groupedMonths, byPeriod, tags]);

	const chartHeight = expanded ? "100%" : 320;

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			<h2 className="text-lg font-semibold text-white mb-4">Keyword Usage Over Time</h2>

			{/* Input row */}
			<div className="flex items-center gap-2 mb-3">
				<input
					type="text"
					value={inputValue}
					onChange={(e) => setInputValue(e.target.value)}
					onKeyDown={handleKeyDown}
					placeholder='Add keyword… use + for AND, , for OR (press Enter)'
					className="flex-1 bg-gray-800 border border-gray-700 text-gray-200 text-sm rounded-lg px-4 py-2 focus:outline-none focus:border-blue-500 placeholder-gray-500"
				/>
				<button
					onClick={addTag}
					className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors"
				>
					Add
				</button>
			</div>

			{/* Tag chips */}
			{tags.length > 0 && (
				<div className="flex flex-wrap gap-2 mb-4">
					{tags.map((tag, i) => (
						<span
							key={tag}
							className="flex items-center gap-1.5 px-3 py-1 bg-gray-700 text-white text-sm rounded-lg"
						>
							<span
								className="w-2 h-2 rounded-full flex-shrink-0"
								style={{ backgroundColor: COLORS[i % COLORS.length] }}
							/>
							{tag}
							<button
								onClick={() => removeTag(tag)}
								className="text-gray-400 hover:text-white ml-1 leading-none"
								aria-label={`Remove ${tag}`}
							>
								×
							</button>
						</span>
					))}
				</div>
			)}

			{/* Chart or empty state */}
			{tags.length === 0 ? (
				<p className="text-gray-500 text-sm text-center py-16">
					Add a keyword above to see usage over time.
				</p>
			) : (
				<div className={expanded ? "flex-1 min-h-0" : ""} style={{ height: expanded ? "100%" : chartHeight }}>
					<ResponsiveContainer width="100%" height="100%">
						<LineChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
							<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
							<XAxis
								dataKey="period"
								tick={{ fill: "#9ca3af", fontSize: 11 }}
								axisLine={{ stroke: "#4b5563" }}
								tickLine={false}
							/>
							<YAxis
								tick={{ fill: "#9ca3af", fontSize: 11 }}
								axisLine={false}
								tickLine={false}
								allowDecimals={false}
							/>
							<Tooltip content={<KeywordTooltip />} />
							<Legend
								formatter={(value) => (
									<span style={{ color: "#d1d5db", fontSize: 12 }}>{value}</span>
								)}
							/>
							{tags.map((tag, i) => (
								<Line
									key={tag}
									type="monotone"
									dataKey={tag}
									name={tag}
									stroke={COLORS[i % COLORS.length]}
									strokeWidth={2}
									dot={false}
									activeDot={{ r: 4 }}
								/>
							))}
						</LineChart>
					</ResponsiveContainer>
				</div>
			)}
		</div>
	);
}
```

- [ ] **Step 2: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build
```

Expected: no TypeScript errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/charts/KeywordChart.tsx
git commit -m "feat: add KeywordChart component"
```

---

## Task 4: Wire both components into Dashboard

**Files:**
- Modify: `src/components/Dashboard.tsx`

- [ ] **Step 1: Add imports at top of Dashboard.tsx**

After the existing chart imports, add:

```ts
import { MessageSearchSection } from "./MessageSearchSection";
import { KeywordChart } from "./charts/KeywordChart";
```

- [ ] **Step 2: Add sections to the JSX return**

Inside the `<main>` element, after the last `<ExpandableSection>` (the `LongSpeechChart` one), add:

```tsx
<MessageSearchSection
    messages={data.messages}
    selectedUsers={selectedUsers}
    filteredMonthsSet={filteredMonthsSet}
    users={stats.users}
/>

<ExpandableSection>
    {(expanded) => (
        <KeywordChart
            messages={data.messages}
            selectedUsers={selectedUsers}
            filteredMonths={filteredMonths}
            groupedMonths={groupedMonths}
            groupBy={groupBy}
            expanded={expanded}
        />
    )}
</ExpandableSection>
```

- [ ] **Step 3: Verify build**

```bash
cd /mnt/d/sync_dev/telegram_statistics/telegram-history-analysis && pnpm build
```

Expected: clean build, no TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/Dashboard.tsx
git commit -m "feat: wire MessageSearchSection and KeywordChart into Dashboard"
```

---

## Self-Review Checklist

- [x] **Spec coverage:** Message search table (query, filter, paginated table) ✓ | Keyword chart (tags, AND/OR syntax, case-insensitive, multi-series line chart) ✓ | Tag removal chips ✓ | Respects member + date filters ✓ | Respects groupBy periods ✓
- [x] **Placeholders:** None — all steps contain complete code
- [x] **Type consistency:** `GroupBy` imported from `src/utils/groupBy.ts` in both Dashboard and KeywordChart ✓ | `filteredMonthsSet` (Set<string>) passed to MessageSearchSection ✓ | `filteredMonths` (string[]) and `groupedMonths` (string[]) passed to KeywordChart ✓
