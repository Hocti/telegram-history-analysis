import { useState } from "react";
import type { TelegramExport, TelegramMessage } from "./types";
import { FileUpload } from "./components/FileUpload";
import { Dashboard } from "./components/Dashboard";

function App() {
	const [data, setData] = useState<TelegramExport | null>(null);

	function handleMerge(newMessages: TelegramMessage[]) {
		if (!data) return;

		// Determine which file is "newer" by comparing max message IDs.
		// The newer file's version of any duplicate message ID is preferred,
		// because it reflects the most up-to-date user names (renames, etc.).
		const existingMaxId = data.messages.reduce((max, m) => Math.max(max, m.id), -Infinity);
		const newMaxId = newMessages.reduce((max, m) => Math.max(max, m.id), -Infinity);

		// Build a map keyed by message ID. Add the "less preferred" source first,
		// then overwrite with the preferred source so duplicates resolve correctly.
		const msgById = new Map<number, TelegramMessage>();
		const [first, second] =
			newMaxId > existingMaxId
				? [data.messages, newMessages] // new file is newer → new wins
				: [newMessages, data.messages]; // existing file is newer (or equal) → existing wins
		for (const msg of first) msgById.set(msg.id, msg);
		for (const msg of second) msgById.set(msg.id, msg);

		const merged = Array.from(msgById.values()).sort((a, b) => a.id - b.id);
		setData({ ...data, messages: merged });
	}

	if (data) {
		return <Dashboard data={data} onReset={() => setData(null)} onMerge={handleMerge} />;
	}

	return <FileUpload onData={setData} />;
}

export default App;
