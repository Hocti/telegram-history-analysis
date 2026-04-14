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
