import { useState } from "react";
import type { TelegramExport, TelegramMessage } from "./types";
import { FileUpload } from "./components/FileUpload";
import { Dashboard } from "./components/Dashboard";

function App() {
	const [data, setData] = useState<TelegramExport | null>(null);

	function handleMerge(newMessages: TelegramMessage[]) {
		if (!data) return;
		const existingIds = new Set(data.messages.map((m) => m.id));
		const unique = newMessages.filter((m) => !existingIds.has(m.id));
		const merged = [...data.messages, ...unique].sort((a, b) => a.id - b.id);
		setData({ ...data, messages: merged });
	}

	if (data) {
		return <Dashboard data={data} onReset={() => setData(null)} onMerge={handleMerge} />;
	}

	return <FileUpload onData={setData} />;
}

export default App;
