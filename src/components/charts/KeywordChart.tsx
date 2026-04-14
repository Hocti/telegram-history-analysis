import { useMemo } from "react";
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

export const KEYWORD_COLORS = [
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

export const MAX_KEYWORD_TAGS = 10;

/** Comma = OR, plus = AND within a group. e.g. "cpu+gpu,bitcoin" → (cpu AND gpu) OR bitcoin */
export function matchesTag(lowerText: string, tag: string): boolean {
	return tag
		.split(",")
		.some((group) =>
			group.split("+").every((term) => lowerText.includes(term.trim().toLowerCase())),
		);
}

interface Props {
	messages: TelegramMessage[];
	selectedUsers: Set<string>;
	filteredMonths: string[];
	groupedMonths: string[];
	groupBy: GroupBy;
	tags: string[];
	expanded?: boolean;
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
	tags,
	expanded,
}: Props) {
	const filteredMonthsSet = useMemo(() => new Set(filteredMonths), [filteredMonths]);

	const byPeriod = useMemo(() => {
		const map = new Map<string, TelegramMessage[]>();
		for (const m of messages) {
			if (m.type !== "message" || !m.from_id) continue;
			if (!selectedUsers.has(m.from_id)) continue;
			const month = getMonth(m.date);
			if (!filteredMonthsSet.has(month)) continue;
			const period = groupBy === "month" ? month : groupKey(month, groupBy);
			if (!map.has(period)) map.set(period, []);
			map.get(period)!.push(m);
		}
		return map;
	}, [messages, selectedUsers, filteredMonthsSet, groupBy]);

	const chartData = useMemo(
		() =>
			groupedMonths.map((period) => {
				const msgs = byPeriod.get(period) ?? [];
				const entry: Record<string, number | string> = { period };
				for (const tag of tags) {
					const lowerTexts = msgs.map((m) => extractText(m).toLowerCase());
					entry[tag] = lowerTexts.filter((t) => matchesTag(t, tag)).length;
				}
				return entry;
			}),
		[groupedMonths, byPeriod, tags],
	);

	if (tags.length === 0) {
		return (
			<p className="text-gray-500 text-sm text-center py-16">
				Add a keyword above to see usage over time.
			</p>
		);
	}

	return (
		<div
			className={expanded ? "flex-1 min-h-0" : ""}
			style={{ height: expanded ? "100%" : 280 }}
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
							stroke={KEYWORD_COLORS[i % KEYWORD_COLORS.length]}
							strokeWidth={2}
							dot={false}
							activeDot={{ r: 4 }}
						/>
					))}
				</LineChart>
			</ResponsiveContainer>
		</div>
	);
}
