import { useMemo } from "react";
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
import type { TelegramMessage } from "../../types";
import { extractText, getMonth } from "../../utils/parseMessages";
import { matchesTag, KEYWORD_COLORS } from "./KeywordChart";

interface Props {
	messages: TelegramMessage[];
	selectedUsers: Set<string>;
	filteredMonthsSet: Set<string>;
	users: Map<string, string>;
	tags: string[];
}

interface TooltipPayloadItem {
	dataKey: string;
	name: string;
	value: number;
	color: string;
}

function UserKeywordTooltip({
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

export function KeywordByUserChart({
	messages,
	selectedUsers,
	filteredMonthsSet,
	users,
	tags,
}: Props) {
	const chartData = useMemo(() => {
		if (tags.length === 0) return [];

		const eligible = messages.filter(
			(m) =>
				m.type === "message" &&
				m.from_id &&
				selectedUsers.has(m.from_id) &&
				filteredMonthsSet.has(getMonth(m.date)),
		);

		const counts = new Map<string, Record<string, number>>();
		for (const uid of selectedUsers) {
			const entry: Record<string, number> = {};
			for (const tag of tags) entry[tag] = 0;
			counts.set(uid, entry);
		}

		for (const m of eligible) {
			const uid = m.from_id!;
			const lowerText = extractText(m).toLowerCase();
			const entry = counts.get(uid)!;
			for (const tag of tags) {
				if (matchesTag(lowerText, tag)) entry[tag]++;
			}
		}

		return Array.from(counts.entries())
			.map(([uid, tagCounts]) => ({
				name: users.get(uid) ?? uid,
				...tagCounts,
				_total: Object.values(tagCounts).reduce((s, v) => s + v, 0),
			}))
			.sort((a, b) => b._total - a._total);
	}, [messages, selectedUsers, filteredMonthsSet, users, tags]);

	if (tags.length === 0) {
		return (
			<p className="text-gray-500 text-sm text-center py-16">
				Add a keyword above to compare usage across users.
			</p>
		);
	}

	return (
		<ResponsiveContainer width="100%" height="100%">
			<BarChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
				<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
				<XAxis
					dataKey="name"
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
				<Tooltip content={<UserKeywordTooltip />} />
				<Legend
					formatter={(value) => (
						<span style={{ color: "#d1d5db", fontSize: 12 }}>{value}</span>
					)}
				/>
				{tags.map((tag, i) => (
					<Bar
						key={tag}
						dataKey={tag}
						name={tag}
						fill={KEYWORD_COLORS[i % KEYWORD_COLORS.length]}
						radius={[3, 3, 0, 0]}
					/>
				))}
			</BarChart>
		</ResponsiveContainer>
	);
}
