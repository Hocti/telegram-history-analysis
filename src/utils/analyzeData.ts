import type { TelegramExport, ProcessedData, MonthlyUserCount, LongSpeechEntry } from "../types";
import { extractText, isInternetCopy, getMonth, detectLongSpeeches } from "./parseMessages";

export function analyzeExport(data: TelegramExport): ProcessedData {
	const users = new Map<string, string>(); // userId -> userName
	const idToMsg = new Map<number, { userId: string; userName: string }>();
	// month -> userId -> count
	const msgCountMap = new Map<string, Map<string, number>>();
	// fromUserId -> toUserId -> count (all time)
	const replyMap = new Map<string, Map<string, number>>();
	// month -> fromUserId -> toUserId -> count
	const monthlyReplyMap = new Map<string, Map<string, Map<string, number>>>();
	const firstMessageMonth = new Map<string, string>();

	const validMessages = data.messages.filter((m) => m.type === "message" && m.from_id && m.from);

	for (const msg of validMessages) {
		const userId = msg.from_id!;
		const userName = msg.from!;
		const text = extractText(msg);
		const month = getMonth(msg.date);

		// Track users
		users.set(userId, userName);

		// Track message id for reply lookups
		idToMsg.set(msg.id, { userId, userName });

		// Skip internet copies for message counts
		if (isInternetCopy(text)) continue;

		// Monthly message count
		if (!msgCountMap.has(month)) msgCountMap.set(month, new Map());
		const monthMap = msgCountMap.get(month)!;
		monthMap.set(userId, (monthMap.get(userId) ?? 0) + 1);

		// First active month
		if (!firstMessageMonth.has(userId)) {
			firstMessageMonth.set(userId, month);
		} else {
			const cur = firstMessageMonth.get(userId)!;
			if (month < cur) firstMessageMonth.set(userId, month);
		}

		// Reply tracking
		if (msg.reply_to_message_id !== undefined) {
			const replyTarget = idToMsg.get(msg.reply_to_message_id);
			if (replyTarget && replyTarget.userId !== userId) {
				// All-time matrix
				if (!replyMap.has(userId)) replyMap.set(userId, new Map());
				const toMap = replyMap.get(userId)!;
				toMap.set(replyTarget.userId, (toMap.get(replyTarget.userId) ?? 0) + 1);

				// Per-month matrix
				if (!monthlyReplyMap.has(month)) monthlyReplyMap.set(month, new Map());
				const mFrom = monthlyReplyMap.get(month)!;
				if (!mFrom.has(userId)) mFrom.set(userId, new Map());
				const mTo = mFrom.get(userId)!;
				mTo.set(replyTarget.userId, (mTo.get(replyTarget.userId) ?? 0) + 1);
			}
		}
	}

	// Build sorted month list
	const allMonths = Array.from(msgCountMap.keys()).sort();

	// Build monthly user count array for recharts
	const monthlyMessageCounts: MonthlyUserCount[] = allMonths.map((month) => {
		const entry: MonthlyUserCount = { month };
		const monthData = msgCountMap.get(month)!;
		for (const [uid, count] of monthData) {
			entry[uid] = count;
		}
		return entry;
	});

	// Long speeches
	const speeches = detectLongSpeeches(validMessages);
	// Group by month + userId
	const speechMap = new Map<string, Map<string, number>>(); // month -> userId -> count
	for (const s of speeches) {
		if (!speechMap.has(s.month)) speechMap.set(s.month, new Map());
		const m = speechMap.get(s.month)!;
		m.set(s.userId, (m.get(s.userId) ?? 0) + 1);
	}

	const longSpeechByMonth: LongSpeechEntry[] = allMonths.map((month) => {
		const entry: LongSpeechEntry = { month };
		const monthData = speechMap.get(month);
		if (monthData) {
			for (const [uid, count] of monthData) {
				entry[uid] = count;
			}
		}
		return entry;
	});

	return {
		users,
		monthlyMessageCounts,
		replyMatrix: replyMap,
		monthlyReplyMatrix: monthlyReplyMap,
		longSpeechByMonth,
		longSpeeches: speeches,
		firstMessageMonth,
		allMonths,
	};
}
