import type { TelegramExport, TelegramMessage } from "../types";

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

// Consecutive messages from same user (with at most 1 interruption by others)
// with combined length >= threshold counts as a "long speech"
export const LONG_SPEECH_CHAR_THRESHOLD = 250;
const MAX_INTERRUPTIONS = 1;

interface SpeechSegment {
	userId: string;
	userName: string;
	month: string;
	totalChars: number;
	messageCount: number;
}

export function detectLongSpeeches(messages: TelegramMessage[]): SpeechSegment[] {
	const results: SpeechSegment[] = [];
	const validMsgs = messages.filter((m) => m.type === "message" && m.from_id && m.from);

	let i = 0;
	while (i < validMsgs.length) {
		const msg = validMsgs[i]!;
		const userId = msg.from_id!;
		const userName = msg.from!;
		const month = getMonth(msg.date);

		let totalChars = 0;
		let msgCount = 0;
		let interruptions = 0;
		let j = i;

		while (j < validMsgs.length) {
			const cur = validMsgs[j]!;
			const text = extractText(cur);

			if (isInternetCopy(text)) {
				j++;
				continue;
			}

			if (cur.from_id === userId) {
				totalChars += text.length;
				msgCount++;
				j++;
			} else {
				interruptions++;
				if (interruptions > MAX_INTERRUPTIONS) break;
				j++;
			}
		}

		if (msgCount >= 3 && totalChars >= LONG_SPEECH_CHAR_THRESHOLD) {
			results.push({ userId, userName, month, totalChars, messageCount: msgCount });
			i = j;
		} else {
			i++;
		}
	}

	return results;
}
