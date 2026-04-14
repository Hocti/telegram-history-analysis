import { useState } from "react";
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
	ReferenceLine,
} from "recharts";
import type { MonthlyUserCount } from "../../types";
import { SortedTooltip, useLegendToggle } from "./shared";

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
	data: MonthlyUserCount[];
	users: Map<string, string>;
	firstMessageMonth: Map<string, string>;
	allMonths: string[];
	hiddenUsers?: Set<string>;
	expanded?: boolean;
}

function findLowActivityUsers(
	data: MonthlyUserCount[],
	users: Map<string, string>,
): Map<string, string> {
	const userIds = Array.from(users.keys());
	const result = new Map<string, string>();

	for (const uid of userIds) {
		let belowSinceMonth: string | null = null;
		let streak = 0;

		for (const entry of data) {
			const userCount = (entry[uid] as number | undefined) ?? 0;
			let total = 0;
			let count = 0;
			for (const uid2 of userIds) {
				if (uid2 === uid) continue;
				const c = (entry[uid2] as number | undefined) ?? 0;
				if (c > 0) {
					total += c;
					count++;
				}
			}
			const avg = count > 0 ? total / count : 0;

			if (avg > 5 && userCount < avg * 0.3) {
				streak++;
				if (streak === 3) belowSinceMonth = entry.month;
			} else {
				streak = 0;
				belowSinceMonth = null;
			}
		}

		if (belowSinceMonth) result.set(uid, belowSinceMonth);
	}

	return result;
}

export function UserActivityChart({ data, users, allMonths, hiddenUsers, expanded }: Props) {
	const userIds = Array.from(users.keys());
	const lowActivity = findLowActivityUsers(data, users);
	const { hidden, legendFormatter, legendClick } = useLegendToggle(hiddenUsers);
	const lowActivityEntries = Array.from(lowActivity.entries());
	const [selectedLowUid, setSelectedLowUid] = useState<string>(
		lowActivityEntries[0]?.[0] ?? "",
	);

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			<h2 className="text-lg font-semibold text-white mb-1">User Activity Over Time</h2>
			<p className="text-gray-500 text-sm mb-4">
				Messages per user per month. Dashed line marks when a user became consistently less active
				than others.
			</p>
			<div className={expanded ? "flex-1 min-h-0" : ""}>
			<ResponsiveContainer width="100%" height={expanded ? "100%" : 400}>
				<LineChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
					<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
					<XAxis
						dataKey="month"
						stroke="#9ca3af"
						tick={{ fontSize: 11 }}
						angle={-45}
						textAnchor="end"
						interval="preserveStartEnd"
					/>
					<YAxis stroke="#9ca3af" tick={{ fontSize: 11 }} />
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
						formatter={(value) => {
							const suffixedMap = new Map(
								Array.from(users.entries()).map(([uid, name]) => {
									const s = lowActivity.get(uid);
									return [uid, s ? `${name} (↓ since ${s})` : name];
								}),
							);
							return legendFormatter(value, suffixedMap);
						}}
						onClick={legendClick}
						wrapperStyle={{ paddingTop: 16, cursor: "pointer" }}
					/>
					{userIds.map((uid, i) => (
						<Line
							key={uid}
							type="monotone"
							dataKey={uid}
							stroke={COLORS[i % COLORS.length]}
							strokeWidth={lowActivity.has(uid) ? 1 : 2}
							strokeDasharray={lowActivity.has(uid) ? "4 4" : undefined}
							dot={false}
							connectNulls
							hide={hidden.has(uid)}
						/>
					))}
					{Array.from(lowActivity.entries()).map(([uid, month]) => {
						const idx = allMonths.indexOf(month);
						if (idx < 0) return null;
						return (
							<ReferenceLine
								key={uid}
								x={month}
								stroke="#6b7280"
								strokeDasharray="2 4"
								label={{
									value: `↓${(users.get(uid) ?? uid).slice(0, 6)}`,
									fill: "#6b7280",
									fontSize: 9,
								}}
							/>
						);
					})}
				</LineChart>
			</ResponsiveContainer>
			</div>

			{lowActivity.size > 0 && (
				<div className="mt-4 p-3 bg-gray-800 rounded-lg flex-shrink-0 flex items-center gap-4">
					<label className="text-gray-400 text-sm font-medium whitespace-nowrap">
						Less active users:
					</label>
					<select
						value={selectedLowUid}
						onChange={(e) => setSelectedLowUid(e.target.value)}
						className="bg-gray-700 text-gray-200 text-sm rounded px-2 py-1 border border-gray-600 focus:outline-none focus:border-gray-400"
					>
						{lowActivityEntries.map(([uid]) => (
							<option key={uid} value={uid}>
								{users.get(uid) ?? uid}
							</option>
						))}
					</select>
					{selectedLowUid && lowActivity.has(selectedLowUid) && (
						<p className="text-gray-500 text-xs">
							Consistently below average since{" "}
							<span className="text-yellow-400">{lowActivity.get(selectedLowUid)}</span>
						</p>
					)}
				</div>
			)}
		</div>
	);
}
