export type GroupBy = "month" | "quarter" | "year" | "all";

export function groupKey(month: string, by: GroupBy): string {
	if (by === "month") return month;
	if (by === "all") return "All";
	const [year, m] = month.split("-");
	if (by === "year") return year!;
	const q = Math.ceil(parseInt(m!) / 3);
	return `${year} Q${q}`;
}
