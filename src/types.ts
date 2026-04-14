export interface TextEntity {
	type: string;
	text: string;
}

export interface TelegramMessage {
	id: number;
	type: string;
	date: string;
	date_unixtime: string;
	from?: string;
	from_id?: string;
	reply_to_message_id?: number;
	text: string | TextEntity[];
	text_entities?: TextEntity[];
}

export interface TelegramExport {
	name: string;
	type: string;
	id: number;
	messages: TelegramMessage[];
}

export interface UserStats {
	userId: string;
	userName: string;
	messageCount: number;
}

export interface MonthlyUserCount {
	month: string; // "YYYY-MM"
	[userId: string]: number | string;
}

export interface ReplyPair {
	from: string;
	to: string;
	count: number;
}

export interface LongSpeechEntry {
	month: string;
	[userId: string]: number | string;
}

export interface SpeechSegment {
	userId: string;
	userName: string;
	month: string;
	totalChars: number;
	messageCount: number;
	startMsgId: number;
	endMsgId: number;
	startTimestamp: number; // ms epoch
	endTimestamp: number;   // ms epoch
}

export interface ProcessedData {
	users: Map<string, string>; // userId -> userName
	monthlyMessageCounts: MonthlyUserCount[];
	replyMatrix: Map<string, Map<string, number>>; // from -> to -> count (all time)
	// month -> fromUserId -> toUserId -> count
	monthlyReplyMatrix: Map<string, Map<string, Map<string, number>>>;
	longSpeechByMonth: LongSpeechEntry[];
	longSpeeches: SpeechSegment[];
	firstMessageMonth: Map<string, string>; // userId -> first month active
	allMonths: string[];
}
