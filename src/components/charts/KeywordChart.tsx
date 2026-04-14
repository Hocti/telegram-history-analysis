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
	filteredMonths: string[]; // ordered raw "YYYY-MM" strings after date filter
	groupedMonths: string[]; // periods after groupBy aggregation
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

	const chartHeight = 320;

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
					placeholder="Add keyword… use + for AND, , for OR (press Enter)"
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
				<div
					className={expanded ? "flex-1 min-h-0" : ""}
					style={{ height: expanded ? "100%" : chartHeight }}
				>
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
