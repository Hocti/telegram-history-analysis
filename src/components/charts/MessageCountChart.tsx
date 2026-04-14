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
	hiddenUsers?: Set<string>;
	expanded?: boolean;
}

export function MessageCountChart({ data, users, hiddenUsers, expanded }: Props) {
	const userIds = Array.from(users.keys());
	const { hidden, legendFormatter, legendClick } = useLegendToggle(hiddenUsers);

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			<h2 className="text-lg font-semibold text-white mb-4">Monthly Message Count per User</h2>
			<div className={expanded ? "flex-1 min-h-0" : ""}>
			<ResponsiveContainer width="100%" height={expanded ? "100%" : 360}>
				<BarChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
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
						formatter={(value) => legendFormatter(value, users)}
						onClick={legendClick}
						wrapperStyle={{ paddingTop: 16, cursor: "pointer" }}
					/>
					{userIds.map((uid, i) => (
						<Bar
							key={uid}
							dataKey={uid}
							stackId="a"
							fill={COLORS[i % COLORS.length]}
							hide={hidden.has(uid)}
						/>
					))}
				</BarChart>
			</ResponsiveContainer>
			</div>
		</div>
	);
}
