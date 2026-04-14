import { useState, useMemo } from "react";
import type { TelegramMessage } from "../types";
import { extractText, getMonth } from "../utils/parseMessages";

const PAGE_SIZE = 25;

interface Props {
	messages: TelegramMessage[];
	selectedUsers: Set<string>;
	filteredMonthsSet: Set<string>;
	users: Map<string, string>;
}

function formatDate(date: string): string {
	// date is ISO like "2017-06-15T10:21:10" — trim to "2017-06-15 10:21"
	return date.slice(0, 16).replace("T", " ");
}

export function MessageSearchSection({ messages, selectedUsers, filteredMonthsSet, users }: Props) {
	const [inputValue, setInputValue] = useState("");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(0);

	function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
		if (e.key === "Enter") {
			setQuery(inputValue.trim());
			setPage(0);
		}
	}

	const results = useMemo(() => {
		if (!query) return [];
		const lower = query.toLowerCase();
		return messages.filter((m) => {
			if (m.type !== "message" || !m.from_id) return false;
			if (!selectedUsers.has(m.from_id)) return false;
			if (!filteredMonthsSet.has(getMonth(m.date))) return false;
			return extractText(m).toLowerCase().includes(lower);
		});
	}, [messages, selectedUsers, filteredMonthsSet, query]);

	const totalPages = Math.ceil(results.length / PAGE_SIZE);
	const pageSlice = results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

	return (
		<div className="bg-gray-900 rounded-xl p-6">
			<h2 className="text-lg font-semibold text-white mb-4">Message Search</h2>

			<input
				type="text"
				value={inputValue}
				onChange={(e) => setInputValue(e.target.value)}
				onKeyDown={handleKeyDown}
				placeholder="Search messages… (press Enter)"
				className="w-full bg-gray-800 border border-gray-700 text-gray-200 text-sm rounded-lg px-4 py-2 focus:outline-none focus:border-blue-500 placeholder-gray-500"
			/>

			{query && (
				<p className="text-gray-400 text-sm mt-3">
					{results.length === 0
						? "No messages found."
						: `${results.length.toLocaleString()} message${results.length !== 1 ? "s" : ""} found`}
				</p>
			)}

			{results.length > 0 && (
				<>
					<div className="mt-3 overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="text-gray-400 text-xs uppercase text-left">
									<th className="pb-2 pr-4 whitespace-nowrap font-medium">
										Datetime
									</th>
									<th className="pb-2 pr-4 whitespace-nowrap font-medium">
										Author
									</th>
									<th className="pb-2 font-medium">Message</th>
								</tr>
							</thead>
							<tbody>
								{pageSlice.map((m) => (
									<tr key={m.id} className="border-t border-gray-800">
										<td className="py-2 pr-4 text-gray-400 whitespace-nowrap align-top">
											{formatDate(m.date)}
										</td>
										<td className="py-2 pr-4 text-gray-300 whitespace-nowrap align-top">
											{users.get(m.from_id!) ?? m.from ?? m.from_id}
										</td>
										<td className="py-2 text-gray-200 break-words align-top">
											{extractText(m).split("\n").map((line, i, a) => <span key={i}>{line}{i < a.length - 1 && <br />}</span>)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>

					{totalPages > 1 && (
						<div className="flex items-center justify-between mt-4">
							<button
								onClick={() => setPage((p) => Math.max(0, p - 1))}
								disabled={page === 0}
								className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors disabled:opacity-40"
							>
								← Prev
							</button>
							<span className="text-gray-400 text-sm">
								Page {page + 1} of {totalPages}
							</span>
							<button
								onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
								disabled={page === totalPages - 1}
								className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-lg transition-colors disabled:opacity-40"
							>
								Next →
							</button>
						</div>
					)}
				</>
			)}
		</div>
	);
}
