import { useState, useMemo } from "react";
import type { TelegramMessage } from "../types";
import { type GroupBy } from "../utils/groupBy";
import { KeywordChart, KEYWORD_COLORS, MAX_KEYWORD_TAGS } from "./charts/KeywordChart";
import { KeywordByUserChart } from "./charts/KeywordByUserChart";

interface Props {
	messages: TelegramMessage[];
	selectedUsers: Set<string>;
	filteredMonths: string[];
	filteredMonthsSet: Set<string>;
	groupedMonths: string[];
	groupBy: GroupBy;
	users: Map<string, string>;
	expanded?: boolean;
}

export function KeywordSection({
	messages,
	selectedUsers,
	filteredMonths,
	filteredMonthsSet,
	groupedMonths,
	groupBy,
	users,
	expanded,
}: Props) {
	const [inputValue, setInputValue] = useState("");
	const [tags, setTags] = useState<string[]>([]);

	function addTag() {
		const trimmed = inputValue.trim();
		if (!trimmed || tags.includes(trimmed) || tags.length >= MAX_KEYWORD_TAGS) return;
		setTags((prev) => [...prev, trimmed]);
		setInputValue("");
	}

	function removeTag(tag: string) {
		setTags((prev) => prev.filter((t) => t !== tag));
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
		if (e.key === "Enter") addTag();
	}

	const isEmpty = tags.length === 0;

	// In expanded mode we want both charts to fill the available height
	const chartContainerClass = expanded ? "flex-1 min-h-0" : "";

	const byUserPlaceholderHeight = useMemo(() => (isEmpty ? "auto" : 280), [isEmpty]);

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			<h2 className="text-lg font-semibold text-white mb-4">Keyword Analysis</h2>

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
				<div className="flex flex-wrap gap-2 mb-5">
					{tags.map((tag, i) => (
						<span
							key={tag}
							className="flex items-center gap-1.5 px-3 py-1 bg-gray-700 text-white text-sm rounded-lg"
						>
							<span
								className="w-2 h-2 rounded-full flex-shrink-0"
								style={{ backgroundColor: KEYWORD_COLORS[i % KEYWORD_COLORS.length] }}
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

			{/* Charts: side-by-side on md+, stacked on mobile */}
			<div
				className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${chartContainerClass}`}
			>
				{/* Over Time */}
				<div className={expanded ? "flex flex-col min-h-0" : ""}>
					<p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">
						Over Time
					</p>
					<div
						className={expanded ? "flex-1 min-h-0" : ""}
						style={expanded ? undefined : { height: isEmpty ? "auto" : 280 }}
					>
						<KeywordChart
							messages={messages}
							selectedUsers={selectedUsers}
							filteredMonths={filteredMonths}
							groupedMonths={groupedMonths}
							groupBy={groupBy}
							tags={tags}
							expanded={expanded}
						/>
					</div>
				</div>

				{/* By User */}
				<div className={expanded ? "flex flex-col min-h-0" : ""}>
					<p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">
						By User
					</p>
					<div
						className={expanded ? "flex-1 min-h-0" : ""}
						style={expanded ? undefined : { height: byUserPlaceholderHeight }}
					>
						<KeywordByUserChart
							messages={messages}
							selectedUsers={selectedUsers}
							filteredMonthsSet={filteredMonthsSet}
							users={users}
							tags={tags}
						/>
					</div>
				</div>
			</div>
		</div>
	);
}
