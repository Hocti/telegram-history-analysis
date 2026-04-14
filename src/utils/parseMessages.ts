import type { TelegramExport, TelegramMessage, SpeechSegment } from "../types";

export function extractText(msg: TelegramMessage): string {
	if (typeof msg.text === "string") return msg.text;
	if (Array.isArray(msg.text)) return msg.text.map((e) => e.text).join("");
	return "";
}

export function isInternetCopy(text: string): boolean {
	// Long message containing Chinese period 。 is likely copied from internet
	return text.length > 50 && text.includes("。");
}

export function getMonth(date: string): string {
	return date.slice(0, 7); // "YYYY-MM"
}

export function parseTelegramExport(raw: unknown): TelegramExport {
	const data = raw as TelegramExport;
	if (!data.messages || !Array.isArray(data.messages)) {
		throw new Error("Invalid Telegram export format: missing messages array");
	}
	return data;
}

// A "long speech" = a user's episode (bounded by 30-min silences) where their
// total chars >= threshold AND they wrote more than all other users combined
// in that same time window.
export const LONG_SPEECH_CHAR_THRESHOLD = 250;
const SILENCE_MS = 30 * 60 * 1000;

export function getTimestamp(msg: TelegramMessage): number {
	if (msg.date_unixtime) return parseInt(msg.date_unixtime) * 1000;
	return new Date(msg.date).getTime();
}

export function detectLongSpeeches(messages: TelegramMessage[]): SpeechSegment[] {
	const results: SpeechSegment[] = [];
	const validMsgs = messages.filter((m) => m.type === "message" && m.from_id && m.from);

	// Pre-compute timestamps and char counts once
	const msgTs = validMsgs.map(getTimestamp);
	const msgChars = validMsgs.map((m) => {
		const text = extractText(m);
		return isInternetCopy(text) ? 0 : text.length;
	});

	// Prefix sum over all chars for O(1) range queries
	const prefix = new Array<number>(validMsgs.length + 1).fill(0);
	for (let i = 0; i < validMsgs.length; i++) {
		prefix[i + 1] = prefix[i] + msgChars[i]!;
	}

	// First index with ts >= target (assumes msgTs is sorted)
	function lowerBound(target: number): number {
		let lo = 0,
			hi = validMsgs.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (msgTs[mid]! < target) lo = mid + 1;
			else hi = mid;
		}
		return lo;
	}

	// Last index with ts <= target
	function upperBound(target: number): number {
		let lo = 0,
			hi = validMsgs.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (msgTs[mid]! <= target) lo = mid + 1;
			else hi = mid;
		}
		return lo - 1;
	}

	// Group each user's message indices in original order
	const byUser = new Map<string, number[]>();
	for (let i = 0; i < validMsgs.length; i++) {
		const uid = validMsgs[i]!.from_id!;
		if (!byUser.has(uid)) byUser.set(uid, []);
		byUser.get(uid)!.push(i);
	}

	for (const [userId, indices] of byUser) {
		let epStart = 0;
		for (let i = 1; i <= indices.length; i++) {
			const ended =
				i === indices.length ||
				msgTs[indices[i]!]! - msgTs[indices[i - 1]!]! > SILENCE_MS;

			if (!ended) continue;

			const firstIdx = indices[epStart]!;
			const lastIdx = indices[i - 1]!;
			const epLen = i - epStart;

			let userChars = 0;
			for (let k = epStart; k < i; k++) userChars += msgChars[indices[k]!]!;

			epStart = i;

			if (userChars < LONG_SPEECH_CHAR_THRESHOLD) continue;

			// Total chars in window via prefix sum + binary search
			const lo = lowerBound(msgTs[firstIdx]!);
			const hi = upperBound(msgTs[lastIdx]!);
			const totalInWindow = hi >= lo ? prefix[hi + 1]! - prefix[lo]! : 0;

			if (userChars > totalInWindow - userChars) {
				results.push({
					userId,
					userName: validMsgs[firstIdx]!.from!,
					month: getMonth(validMsgs[firstIdx]!.date),
					totalChars: userChars,
					messageCount: epLen,
					startMsgId: validMsgs[firstIdx]!.id,
					endMsgId: validMsgs[lastIdx]!.id,
					startTimestamp: msgTs[firstIdx]!,
					endTimestamp: msgTs[lastIdx]!,
				});
			}
		}
	}

	return results;
}
