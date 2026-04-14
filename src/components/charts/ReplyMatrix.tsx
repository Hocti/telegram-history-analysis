import { useState, useMemo, useEffect } from "react";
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
	replyMatrix: Map<string, Map<string, number>>;
	monthlyReplyMatrix: Map<string, Map<string, Map<string, number>>>;
	users: Map<string, string>;
	allMonths: string[];
	selectedUsers?: Set<string>;
	expanded?: boolean;
}

function cellBg(count: number, max: number, rowTotal: number): string {
	if (count === 0) return "bg-gray-800";
	if (rowTotal > 0 && count < rowTotal * 0.01) return "bg-gray-950 border border-gray-700";
	const t = Math.min(count / max, 1);
	if (t < 0.25) return "bg-blue-900";
	if (t < 0.5) return "bg-blue-700";
	if (t < 0.75) return "bg-blue-500";
	return "bg-blue-300";
}

// Build aggregated from->to->count matrix for the selected months
function buildMatrix(
	monthlyReplyMatrix: Map<string, Map<string, Map<string, number>>>,
	replyMatrix: Map<string, Map<string, number>>,
	selectedMonth: string | null,
): Map<string, Map<string, number>> {
	if (!selectedMonth) return replyMatrix;
	return monthlyReplyMatrix.get(selectedMonth) ?? new Map();
}

export function ReplyMatrix({
	replyMatrix,
	monthlyReplyMatrix,
	users,
	allMonths,
	selectedUsers,
	expanded,
}: Props) {
	const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
	const [drillUser, setDrillUser] = useState<string | null>(null);

	// Reset internal month selector and drill when available months change
	useEffect(() => {
		setSelectedMonth((prev) => (prev && allMonths.includes(prev) ? prev : null));
		setDrillUser(null);
	}, [allMonths]);

	const allUserIds = Array.from(users.keys());
	const hiddenUsers = useMemo(
		() =>
			selectedUsers
				? new Set(allUserIds.filter((uid) => !selectedUsers.has(uid)))
				: undefined,
		[selectedUsers, allUserIds],
	);
	const { hidden, legendFormatter, legendClick } = useLegendToggle(hiddenUsers);

	const userIds = selectedUsers
		? allUserIds.filter((uid) => selectedUsers.has(uid))
		: allUserIds;

	const matrix = useMemo(
		() => buildMatrix(monthlyReplyMatrix, replyMatrix, selectedMonth),
		[monthlyReplyMatrix, replyMatrix, selectedMonth],
	);

	let max = 1;
	for (const [, toMap] of matrix) {
		for (const [, count] of toMap) {
			if (count > max) max = count;
		}
	}

	const shortName = (uid: string) => {
		const name = users.get(uid) ?? uid;
		return name.length > 12 ? name.slice(0, 11) + "…" : name;
	};

	// Drill-down: monthly breakdown of drillUser → each target
	const drillData = useMemo(() => {
		if (!drillUser) return [];
		// Other users this person has ever replied to
		const targets = userIds.filter((uid) => uid !== drillUser);
		return allMonths.map((month) => {
			const entry: Record<string, string | number> = { month };
			const fromMap = monthlyReplyMatrix.get(month)?.get(drillUser);
			for (const tid of targets) {
				entry[tid] = fromMap?.get(tid) ?? 0;
			}
			return entry;
		});
	}, [drillUser, monthlyReplyMatrix, allMonths, userIds]);

	const drillTargets = useMemo(() => {
		if (!drillUser) return [];
		// Only include targets this user has replied to at least once
		return userIds.filter(
			(uid) =>
				uid !== drillUser &&
				allMonths.some((m) => (monthlyReplyMatrix.get(m)?.get(drillUser)?.get(uid) ?? 0) > 0),
		);
	}, [drillUser, userIds, allMonths, monthlyReplyMatrix]);

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			{/* Header row */}
			<div className="flex items-start justify-between gap-4 mb-4 flex-wrap flex-shrink-0">
				<div>
					<h2 className="text-lg font-semibold text-white">Reply Matrix</h2>
					{!drillUser && (
						<p className="text-gray-500 text-sm mt-0.5">
							Row = who replied · Column = who they replied to · Click a name to drill down
						</p>
					)}
				</div>

				{/* Month filter — only shown on matrix view */}
				{!drillUser && (
					<select
						value={selectedMonth ?? ""}
						onChange={(e) => setSelectedMonth(e.target.value || null)}
						className="bg-gray-800 border border-gray-700 text-gray-300 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500"
					>
						<option value="">All time</option>
						{allMonths.map((m) => (
							<option key={m} value={m}>
								{m}
							</option>
						))}
					</select>
				)}
			</div>

			{drillUser ? (
				/* ── Drill-down view ── */
				<div className={expanded ? "flex-1 min-h-0 flex flex-col" : ""}>
					<div className="flex items-center gap-3 mb-4 flex-shrink-0">
						<button
							onClick={() => setDrillUser(null)}
							className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors"
						>
							← Back
						</button>
						<span className="text-white font-medium">
							{users.get(drillUser) ?? drillUser}
							<span className="text-gray-400 font-normal"> — replies to others by month</span>
						</span>
					</div>

					{drillTargets.length === 0 ? (
						<p className="text-gray-500 text-sm">No replies recorded for this user.</p>
					) : (
						<div className={expanded ? "flex-1 min-h-0" : ""}>
						<ResponsiveContainer width="100%" height={expanded ? "100%" : 360}>
							<BarChart data={drillData} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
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
											payload={
												props.payload as Parameters<
													typeof SortedTooltip
												>[0]["payload"]
											}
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
								{drillTargets.map((tid, i) => (
									<Bar
										key={tid}
										dataKey={tid}
										stackId="a"
										fill={COLORS[i % COLORS.length]}
										hide={hidden.has(tid)}
									/>
								))}
							</BarChart>
						</ResponsiveContainer>
						</div>
					)}
				</div>
			) : (
				/* ── Matrix view ── */
				<div className={`overflow-x-auto ${expanded ? "flex-1 overflow-y-auto" : ""}`}>
					<table className="border-collapse text-xs">
						<thead>
							<tr>
								<th className="w-28 text-right pr-2 text-gray-400 font-normal pb-6">→ to</th>
								{userIds.map((uid) => (
									<th
										key={uid}
										className="w-16 text-center text-gray-400 font-normal pb-1"
										title={users.get(uid)}
									>
										<button
											onClick={() => setDrillUser(uid)}
											className="inline-block -rotate-45 origin-bottom-left translate-y-4 whitespace-nowrap hover:text-blue-400 transition-colors cursor-pointer"
										>
											{shortName(uid)}
										</button>
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{userIds.map((fromId) => {
								const rowTotal = userIds.reduce(
									(s, toId) => s + (matrix.get(fromId)?.get(toId) ?? 0),
									0,
								);
								return (
								<tr key={fromId}>
									<td className="text-right pr-2 text-gray-400 whitespace-nowrap">
										<button
											onClick={() => setDrillUser(fromId)}
											className="hover:text-blue-400 transition-colors cursor-pointer"
											title={users.get(fromId)}
										>
											{shortName(fromId)}
										</button>
									</td>
									{userIds.map((toId) => {
										const count = matrix.get(fromId)?.get(toId) ?? 0;
										return (
											<td key={toId} className="p-0.5">
												<div
													className={`w-12 h-8 rounded flex items-center justify-center text-white font-medium ${cellBg(count, max, rowTotal)}`}
													title={`${users.get(fromId)} → ${users.get(toId)}: ${count}`}
												>
													{count > 0 ? count : ""}
												</div>
											</td>
										);
									})}
								</tr>
								);
							})}
						</tbody>
					</table>

					{/* Legend */}
					<div className="flex items-center gap-2 mt-4 text-xs text-gray-500">
						<div className="w-6 h-4 rounded bg-gray-950 border border-gray-700" />
						<span className="mr-2">Very low (&lt;1%)</span>
						<span>Low</span>
						{["bg-blue-900", "bg-blue-700", "bg-blue-500", "bg-blue-300"].map((c) => (
							<div key={c} className={`w-6 h-4 rounded ${c}`} />
						))}
						<span>High</span>
					</div>
				</div>
			)}
		</div>
	);
}
