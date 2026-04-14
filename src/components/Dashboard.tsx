import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { TelegramExport, TelegramMessage } from "../types";
import { analyzeExport } from "../utils/analyzeData";
import { type GroupBy, groupKey } from "../utils/groupBy";
import { MessageCountChart } from "./charts/MessageCountChart";
import { ReplyMatrix } from "./charts/ReplyMatrix";
import { ReplyNetworkGraph } from "./charts/ReplyNetworkGraph";
import { UserActivityChart } from "./charts/UserActivityChart";
import { LongSpeechChart } from "./charts/LongSpeechChart";
import { MessageSearchSection } from "./MessageSearchSection";
import { KeywordSection } from "./KeywordSection";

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
	data: TelegramExport;
	onReset: () => void;
	onMerge: (messages: TelegramMessage[]) => void;
}

// ── Aggregation helpers ──────────────────────────────────────────────────────

type MonthlyEntry = { month: string; [key: string]: number | string };

function aggregateEntries(data: MonthlyEntry[], by: GroupBy): MonthlyEntry[] {
	if (by === "month") return data;
	if (data.length === 0) return [];

	const groups = new Map<string, MonthlyEntry>();
	for (const row of data) {
		const key = groupKey(row.month, by);
		if (!groups.has(key)) groups.set(key, { month: key });
		const entry = groups.get(key)!;
		for (const [k, v] of Object.entries(row)) {
			if (k === "month") continue;
			entry[k] = ((entry[k] as number) || 0) + ((v as number) || 0);
		}
	}
	return Array.from(groups.values());
}

function aggregateMonths(months: string[], by: GroupBy): string[] {
	if (by === "month") return months;
	const seen = new Set<string>();
	const result: string[] = [];
	for (const m of months) {
		const key = groupKey(m, by);
		if (!seen.has(key)) {
			seen.add(key);
			result.push(key);
		}
	}
	return result;
}

// ── Expandable section wrapper ───────────────────────────────────────────────

function ExpandableSection({ children }: { children: (expanded: boolean) => ReactNode }) {
	const [expanded, setExpanded] = useState(false);

	if (expanded) {
		return (
			<div className="fixed inset-0 z-50 bg-gray-950 overflow-hidden flex flex-col">
				<div className="flex justify-end p-3 flex-shrink-0">
					<button
						onClick={() => setExpanded(false)}
						className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors"
					>
						✕ Collapse
					</button>
				</div>
				<div className="flex-1 min-h-0 px-6 pb-6">{children(true)}</div>
			</div>
		);
	}

	return (
		<div className="relative group">
			<button
				onClick={() => setExpanded(true)}
				className="absolute top-3 right-3 z-10 px-2 py-1 bg-gray-800/80 hover:bg-gray-700 rounded-lg text-gray-500 hover:text-white transition-all text-xs opacity-0 group-hover:opacity-100"
				title="Expand to full screen"
			>
				⛶ expand
			</button>
			{children(false)}
		</div>
	);
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export function Dashboard({ data, onReset, onMerge }: Props) {
	const stats = useMemo(() => analyzeExport(data), [data]);
	const mergeRef = useRef<HTMLInputElement>(null);
	const [mergeError, setMergeError] = useState<string | null>(null);
	const [mergeLoading, setMergeLoading] = useState(false);
	const [mergeCount, setMergeCount] = useState(0);

	// ── Filters ──────────────────────────────────────────────────────────────
	const [selectedUsers, setSelectedUsers] = useState<Set<string>>(
		() => new Set(stats.users.keys()),
	);
	const [dateRange, setDateRange] = useState<{ start: string; end: string } | null>(null);
	const [groupBy, setGroupBy] = useState<GroupBy>("month");


	useEffect(() => {
		setSelectedUsers(new Set(stats.users.keys()));
		setDateRange(null);
		setGroupBy("month");
	}, [stats]);

	// ── Merge handler ─────────────────────────────────────────────────────────
	async function handleMergeFile(file: File) {
		setMergeError(null);
		setMergeLoading(true);
		try {
			const text = await file.text();
			const raw = JSON.parse(text);
			if (!raw.messages || !Array.isArray(raw.messages)) {
				throw new Error("Invalid file: missing messages array");
			}
			onMerge(raw.messages as TelegramMessage[]);
			setMergeCount((c) => c + 1);
		} catch (e) {
			setMergeError(e instanceof Error ? e.message : "Failed to parse file");
		} finally {
			setMergeLoading(false);
			if (mergeRef.current) mergeRef.current.value = "";
		}
	}

	function downloadMerged() {
		const json = JSON.stringify(data, null, 2);
		const blob = new Blob([json], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${data.name ?? "merged"}.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	// ── User totals (sorted desc, insertion-order index for chart colors) ────
	const sortedUserTotals = useMemo(() => {
		const allUserIds = Array.from(stats.users.keys());
		return Array.from(stats.users.entries())
			.map(([uid, name]) => {
				const colorIdx = allUserIds.indexOf(uid);
				const total = stats.monthlyMessageCounts.reduce(
					(s, m) => s + ((m[uid] as number) || 0),
					0,
				);
				return { uid, name, total, colorIdx };
			})
			.sort((a, b) => b.total - a.total);
	}, [stats]);

	const userTotals = useMemo(
		() => new Map(sortedUserTotals.map((u) => [u.uid, u.total])),
		[sortedUserTotals],
	);

	const hiddenUsers = useMemo(
		() => new Set(Array.from(stats.users.keys()).filter((uid) => !selectedUsers.has(uid))),
		[stats.users, selectedUsers],
	);

	const totalMessages = stats.monthlyMessageCounts.reduce(
		(sum, m) =>
			sum + Array.from(stats.users.keys()).reduce((s, uid) => s + ((m[uid] as number) || 0), 0),
		0,
	);

	// ── Member filter helpers ─────────────────────────────────────────────────
	const allSelected = selectedUsers.size === stats.users.size;

	function toggleAll() {
		setSelectedUsers(allSelected ? new Set() : new Set(stats.users.keys()));
	}

	function selectTopHalf() {
		const half = Math.ceil(sortedUserTotals.length / 2);
		setSelectedUsers(new Set(sortedUserTotals.slice(0, half).map((u) => u.uid)));
	}

	function toggleUser(uid: string) {
		setSelectedUsers((prev) => {
			const next = new Set(prev);
			if (next.has(uid)) next.delete(uid);
			else next.add(uid);
			return next;
		});
	}

	// ── Date range helpers ────────────────────────────────────────────────────
	const firstMonth = stats.allMonths[0] ?? "";
	const lastMonth = stats.allMonths[stats.allMonths.length - 1] ?? "";
	const rangeStart = dateRange?.start ?? firstMonth;
	const rangeEnd = dateRange?.end ?? lastMonth;

	function changeRangeStart(start: string) {
		const end = start > rangeEnd ? start : rangeEnd;
		setDateRange(start === firstMonth && end === lastMonth ? null : { start, end });
	}

	function changeRangeEnd(end: string) {
		const start = end < rangeStart ? end : rangeStart;
		setDateRange(start === firstMonth && end === lastMonth ? null : { start, end });
	}

	// ── Filtered + grouped data ───────────────────────────────────────────────
	const filteredMonths = useMemo(() => {
		if (!dateRange) return stats.allMonths;
		return stats.allMonths.filter((m) => m >= dateRange.start && m <= dateRange.end);
	}, [stats.allMonths, dateRange]);

	const filteredMonthsSet = useMemo(() => new Set(filteredMonths), [filteredMonths]);

	const filteredMessageCounts = useMemo(
		() =>
			dateRange
				? stats.monthlyMessageCounts.filter((m) => filteredMonthsSet.has(m.month))
				: stats.monthlyMessageCounts,
		[stats.monthlyMessageCounts, filteredMonthsSet, dateRange],
	);

	const filteredLongSpeech = useMemo(
		() =>
			dateRange
				? stats.longSpeechByMonth.filter((m) => filteredMonthsSet.has(m.month))
				: stats.longSpeechByMonth,
		[stats.longSpeechByMonth, filteredMonthsSet, dateRange],
	);

	const filteredSpeeches = useMemo(
		() =>
			dateRange
				? stats.longSpeeches.filter((s) => filteredMonthsSet.has(s.month))
				: stats.longSpeeches,
		[stats.longSpeeches, filteredMonthsSet, dateRange],
	);

	// Aggregate over filtered months for the "all time" reply matrix view
	const filteredReplyMatrix = useMemo(() => {
		if (!dateRange) return stats.replyMatrix;
		const result = new Map<string, Map<string, number>>();
		for (const month of filteredMonths) {
			const monthData = stats.monthlyReplyMatrix.get(month);
			if (!monthData) continue;
			for (const [from, toMap] of monthData) {
				if (!result.has(from)) result.set(from, new Map());
				const fromResult = result.get(from)!;
				for (const [to, count] of toMap) {
					fromResult.set(to, (fromResult.get(to) ?? 0) + count);
				}
			}
		}
		return result;
	}, [stats.replyMatrix, stats.monthlyReplyMatrix, filteredMonths, dateRange]);

	// Apply group-by aggregation on top of the filtered data
	const groupedMessageCounts = useMemo(
		() => aggregateEntries(filteredMessageCounts, groupBy),
		[filteredMessageCounts, groupBy],
	);

	const groupedLongSpeech = useMemo(
		() => aggregateEntries(filteredLongSpeech, groupBy),
		[filteredLongSpeech, groupBy],
	);

	const groupedMonths = useMemo(
		() => aggregateMonths(filteredMonths, groupBy),
		[filteredMonths, groupBy],
	);

	// ── Reply Matrix grouped months ───────────────────────────────────────────
	// Build a per-period reply matrix that matches the current groupBy so the
	// matrix's internal date selector shows the same periods as the other charts.
	const groupedMonthlyReplyMatrix = useMemo(() => {
		if (groupBy === "month") {
			// Just filter by date range — no aggregation needed
			if (!dateRange) return stats.monthlyReplyMatrix;
			const result = new Map<string, Map<string, Map<string, number>>>();
			for (const month of filteredMonths) {
				const d = stats.monthlyReplyMatrix.get(month);
				if (d) result.set(month, d);
			}
			return result;
		}
		// Aggregate monthly data into the groupBy periods
		const result = new Map<string, Map<string, Map<string, number>>>();
		for (const month of filteredMonths) {
			const key = groupKey(month, groupBy);
			const monthData = stats.monthlyReplyMatrix.get(month);
			if (!monthData) continue;
			if (!result.has(key)) result.set(key, new Map());
			const periodData = result.get(key)!;
			for (const [from, toMap] of monthData) {
				if (!periodData.has(from)) periodData.set(from, new Map());
				const fromData = periodData.get(from)!;
				for (const [to, count] of toMap) {
					fromData.set(to, (fromData.get(to) ?? 0) + count);
				}
			}
		}
		return result;
	}, [stats.monthlyReplyMatrix, filteredMonths, groupBy, dateRange]);

	// ── UI ────────────────────────────────────────────────────────────────────
	const groupByOptions: { label: string; key: GroupBy }[] = [
		{ label: "Month", key: "month" },
		{ label: "Quarter", key: "quarter" },
		{ label: "Year", key: "year" },
		{ label: "All", key: "all" },
	];

	return (
		<div className="min-h-screen bg-gray-950 text-white">
			<header className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex items-center justify-between">
				<div>
					<h1 className="text-xl font-bold">{data.name}</h1>
					<p className="text-gray-400 text-sm">
						{stats.users.size} users · {totalMessages.toLocaleString()} messages ·{" "}
						{stats.allMonths.length} months
					</p>
				</div>
				<div className="flex items-center gap-2">
					<input
						ref={mergeRef}
						type="file"
						accept=".json"
						className="hidden"
						onChange={(e) => {
							const f = e.target.files?.[0];
							if (f) handleMergeFile(f);
						}}
					/>
					<button
						onClick={() => mergeRef.current?.click()}
						disabled={mergeLoading}
						title={mergeError ?? undefined}
						className={`px-4 py-2 rounded-lg text-sm transition-colors disabled:opacity-50 ${mergeError ? "bg-red-800 hover:bg-red-700 text-red-200" : "bg-gray-700 hover:bg-gray-600 text-white"}`}
					>
						{mergeLoading ? "Merging…" : mergeError ? "Merge failed" : "Merge file"}
					</button>
					{mergeCount > 0 && (
						<button
							onClick={downloadMerged}
							className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors text-white"
						>
							Download merged
						</button>
					)}
					<button
						onClick={onReset}
						className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-sm transition-colors"
					>
						Load another file
					</button>
				</div>
			</header>

			<main className="p-6 space-y-6 max-w-7xl mx-auto">
				{/* ── Member filter ── */}
				<div className="bg-gray-900 rounded-xl p-6">
					<div className="flex items-center justify-between mb-4">
						<h2 className="text-lg font-semibold text-white">Members</h2>
						<div className="flex items-center gap-2">
							<button
								onClick={selectTopHalf}
								className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors"
								title="Select only the top 50% by message count"
							>
								Top half
							</button>
							<button
								onClick={toggleAll}
								className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors"
							>
								{allSelected ? "Deselect all" : "Select all"}
							</button>
						</div>
					</div>
					<div className="flex flex-wrap gap-2">
						{sortedUserTotals.map(({ uid, name, total, colorIdx }) => {
							const selected = selectedUsers.has(uid);
							const color = COLORS[colorIdx % COLORS.length];
							return (
								<button
									key={uid}
									onClick={() => toggleUser(uid)}
									className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors border ${
										selected
											? "border-transparent bg-gray-700 text-white"
											: "border-gray-700 bg-gray-800/50 text-gray-500"
									}`}
								>
									<span
										className="w-2 h-2 rounded-full flex-shrink-0"
										style={{ backgroundColor: selected ? color : "#4b5563" }}
									/>
									<span>{name}</span>
									<span
										className={`text-xs tabular-nums ${selected ? "text-gray-400" : "text-gray-600"}`}
									>
										{total.toLocaleString()}
									</span>
								</button>
							);
						})}
					</div>
				</div>

				{/* ── Date range + Group by ── */}
				<div className="bg-gray-900 rounded-xl p-6 space-y-4">
					<h2 className="text-lg font-semibold text-white">Date Range</h2>

					{/* Group by */}
					<div className="flex items-center gap-3">
						<span className="text-gray-400 text-sm w-20 flex-shrink-0">Group by</span>
						<div className="flex items-center gap-1.5">
							{groupByOptions.map(({ label, key }) => (
								<button
									key={key}
									onClick={() => setGroupBy(key)}
									className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
										groupBy === key
											? "bg-blue-600 text-white"
											: "bg-gray-800 hover:bg-gray-700 text-gray-300"
									}`}
								>
									{label}
								</button>
							))}
						</div>
					</div>

					{/* Range selector */}
					<div className="flex items-center gap-3">
						<span className="text-gray-400 text-sm w-20 flex-shrink-0">Range</span>
						<div className="flex items-center gap-2">
							<select
								value={rangeStart}
								onChange={(e) => changeRangeStart(e.target.value)}
								className="bg-gray-800 border border-gray-700 text-gray-300 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500"
							>
								{stats.allMonths.map((m) => (
									<option key={m} value={m}>
										{m}
									</option>
								))}
							</select>
							<span className="text-gray-500 text-sm">—</span>
							<select
								value={rangeEnd}
								onChange={(e) => changeRangeEnd(e.target.value)}
								className="bg-gray-800 border border-gray-700 text-gray-300 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500"
							>
								{stats.allMonths.map((m) => (
									<option key={m} value={m}>
										{m}
									</option>
								))}
							</select>
							{filteredMonths.length < stats.allMonths.length && (
								<span className="text-gray-500 text-sm">
									{filteredMonths.length} month{filteredMonths.length !== 1 ? "s" : ""}
									{groupBy !== "month" && (
										<> · {groupedMonths.length} {groupBy === "year" ? "years" : groupBy === "quarter" ? "quarters" : "period"}</>
									)}
								</span>
							)}
						</div>
					</div>
				</div>

				{/* ── Charts ── */}
				<ExpandableSection>
					{(expanded) => (
						<MessageCountChart
							data={groupedMessageCounts}
							users={stats.users}
							hiddenUsers={hiddenUsers}
							expanded={expanded}
						/>
					)}
				</ExpandableSection>

				<ExpandableSection>
					{(expanded) => (
						<UserActivityChart
							data={groupedMessageCounts}
							users={stats.users}
							firstMessageMonth={stats.firstMessageMonth}
							allMonths={groupedMonths}
							hiddenUsers={hiddenUsers}
							expanded={expanded}
						/>
					)}
				</ExpandableSection>

				<ExpandableSection>
					{(expanded) => (
						<ReplyMatrix
							replyMatrix={filteredReplyMatrix}
							monthlyReplyMatrix={groupedMonthlyReplyMatrix}
							users={stats.users}
							allMonths={groupedMonths}
							selectedUsers={selectedUsers}
							expanded={expanded}
						/>
					)}
				</ExpandableSection>

				<ExpandableSection>
					{(expanded) => (
						<ReplyNetworkGraph
							replyMatrix={filteredReplyMatrix}
							monthlyReplyMatrix={groupedMonthlyReplyMatrix}
							users={stats.users}
							allMonths={groupedMonths}
							userTotals={userTotals}
							selectedUsers={selectedUsers}
							expanded={expanded}
						/>
					)}
				</ExpandableSection>

				<ExpandableSection>
					{(expanded) => (
						<LongSpeechChart
							data={groupedLongSpeech}
							users={stats.users}
							hiddenUsers={hiddenUsers}
							expanded={expanded}
							speeches={filteredSpeeches}
							allMessages={data.messages}
							groupBy={groupBy}
						/>
					)}
				</ExpandableSection>

				<MessageSearchSection
					messages={data.messages}
					selectedUsers={selectedUsers}
					filteredMonthsSet={filteredMonthsSet}
					users={stats.users}
				/>

				<ExpandableSection>
					{(expanded) => (
						<KeywordSection
							messages={data.messages}
							selectedUsers={selectedUsers}
							filteredMonths={filteredMonths}
							filteredMonthsSet={filteredMonthsSet}
							groupedMonths={groupedMonths}
							groupBy={groupBy}
							users={stats.users}
							expanded={expanded}
						/>
					)}
				</ExpandableSection>
			</main>
		</div>
	);
}
