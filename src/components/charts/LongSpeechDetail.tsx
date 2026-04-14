import { useState, useMemo, useEffect } from "react";
import type { SpeechSegment, TelegramMessage } from "../../types";
import { extractText, getTimestamp } from "../../utils/parseMessages";

interface Props {
	period: string;
	speeches: SpeechSegment[];
	allMessages: TelegramMessage[];
	users: Map<string, string>;
	onClose: () => void;
}

export function LongSpeechDetail({ period, speeches, allMessages, users, onClose }: Props) {
	const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
	const [speechIdx, setSpeechIdx] = useState(0);

	useEffect(() => {
		setSpeechIdx(0);
		setSelectedUserId(null);
	}, [period]);

	// Group speeches by userId
	const byUser = useMemo(() => {
		const map = new Map<string, SpeechSegment[]>();
		for (const s of speeches) {
			if (!map.has(s.userId)) map.set(s.userId, []);
			map.get(s.userId)!.push(s);
		}
		return map;
	}, [speeches]);

	// Selected user's speeches sorted chronologically
	const userSpeeches = useMemo(() => {
		if (!selectedUserId) return [];
		return (byUser.get(selectedUserId) ?? [])
			.slice()
			.sort((a, b) => a.startTimestamp - b.startTimestamp);
	}, [selectedUserId, byUser]);

	function selectUser(uid: string) {
		if (selectedUserId === uid) {
			setSelectedUserId(null);
		} else {
			setSelectedUserId(uid);
			setSpeechIdx(0);
		}
	}

	const speech = userSpeeches[speechIdx];

	// All messages within the speech's time range
	const rangeMessages = useMemo(() => {
		if (!speech) return [];
		return allMessages.filter((m) => {
			if (m.type !== "message") return false;
			const ts = getTimestamp(m);
			return ts >= speech.startTimestamp && ts <= speech.endTimestamp;
		});
	}, [speech, allMessages]);

	return (
		<div className="border-t border-gray-700 mt-4 pt-4">
			{/* Header */}
			<div className="flex items-center justify-between mb-3">
				<h3 className="text-sm font-semibold text-gray-300">
					Long Speeches — {period}
				</h3>
				<button
					onClick={onClose}
					className="text-gray-500 hover:text-white text-xs transition-colors"
				>
					✕ Close
				</button>
			</div>

			{/* User list */}
			<div className="flex flex-wrap gap-2 mb-4">
				{Array.from(byUser.entries()).map(([uid, segs]) => {
					const name = users.get(uid) ?? uid;
					const selected = selectedUserId === uid;
					return (
						<button
							key={uid}
							onClick={() => selectUser(uid)}
							className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
								selected
									? "border-transparent bg-blue-700 text-white"
									: "border-gray-700 bg-gray-800 text-gray-400 hover:text-white"
							}`}
						>
							{name} ({segs.length})
						</button>
					);
				})}
			</div>

			{byUser.size === 0 && (
				<p className="text-gray-600 text-sm">No long speeches recorded in this period.</p>
			)}

			{/* Speech pager + message history */}
			{selectedUserId && userSpeeches.length > 0 && (
				<div>
					{/* Pager */}
					<div className="flex items-center gap-3 mb-3">
						<span className="text-gray-400 text-sm">
							Speech {speechIdx + 1} / {userSpeeches.length}
						</span>
						<button
							disabled={speechIdx === 0}
							onClick={() => setSpeechIdx((i) => i - 1)}
							className="px-3 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 rounded text-sm text-gray-300 transition-colors"
						>
							← Prev
						</button>
						<button
							disabled={speechIdx === userSpeeches.length - 1}
							onClick={() => setSpeechIdx((i) => i + 1)}
							className="px-3 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 rounded text-sm text-gray-300 transition-colors"
						>
							Next →
						</button>
						{speech && (
							<span className="text-gray-600 text-xs ml-1">
								{new Date(speech.startTimestamp).toLocaleDateString()} ·{" "}
								{speech.messageCount} msg · {speech.totalChars} chars
							</span>
						)}
					</div>

					{/* Messages */}
					<div className="space-y-1 max-h-96 overflow-y-auto pr-1">
						{rangeMessages.map((m) => {
							const isSpeaker = m.from_id === selectedUserId;
							const ts = getTimestamp(m);
							const time = new Date(ts).toLocaleTimeString([], {
								hour: "2-digit",
								minute: "2-digit",
							});
							const text = extractText(m);
							return (
								<div
									key={m.id}
									className={`px-3 py-1.5 rounded text-sm ${
										isSpeaker ? "bg-blue-900/40" : "bg-gray-800/60"
									}`}
								>
									<span
										className={`font-semibold mr-2 ${
											isSpeaker ? "text-blue-300" : "text-gray-400"
										}`}
									>
										{m.from ?? "Unknown"}
									</span>
									<span className="text-gray-500 text-xs mr-2 font-mono">
										{time}
									</span>
									<span className="text-gray-200">{text.split("\n").map((line, i, a) => <span key={i}>{line}{i < a.length - 1 && <br />}</span>)}</span>
								</div>
							);
						})}
						{rangeMessages.length === 0 && (
							<p className="text-gray-600 text-sm">
								No messages found in this range.
							</p>
						)}
					</div>
				</div>
			)}
		</div>
	);
}
