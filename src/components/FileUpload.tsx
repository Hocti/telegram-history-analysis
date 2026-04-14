import { useRef, useState } from "react";
import type { TelegramExport } from "../types";
import { parseTelegramExport } from "../utils/parseMessages";

interface Props {
	onData: (data: TelegramExport) => void;
}

export function FileUpload({ onData }: Props) {
	const fileRef = useRef<HTMLInputElement>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function handleFile(file: File) {
		setError(null);
		setLoading(true);
		try {
			const text = await file.text();
			const raw = JSON.parse(text);
			const parsed = parseTelegramExport(raw);
			onData(parsed);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Failed to parse file");
		} finally {
			setLoading(false);
		}
	}

	async function loadDemo() {
		setError(null);
		setLoading(true);
		try {
			const res = await fetch("/demo.json");
			if (!res.ok) throw new Error("Failed to fetch demo.json");
			const raw = await res.json();
			const parsed = parseTelegramExport(raw);
			onData(parsed);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Failed to load demo");
		} finally {
			setLoading(false);
		}
	}

	function onDrop(e: React.DragEvent) {
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		if (file) handleFile(file);
	}

	return (
		<div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
			<div className="w-full max-w-lg">
				<h1 className="text-3xl font-bold text-white text-center mb-2">TG Stat</h1>
				<p className="text-gray-400 text-center mb-8">Telegram Group Chat Analyser</p>

				<div
					onDrop={onDrop}
					onDragOver={(e) => e.preventDefault()}
					onClick={() => fileRef.current?.click()}
					className="border-2 border-dashed border-gray-600 rounded-xl p-12 text-center cursor-pointer hover:border-blue-500 hover:bg-gray-900 transition-colors"
				>
					<div className="text-4xl mb-4">📂</div>
					<p className="text-gray-300 font-medium">Drop your Telegram JSON export here</p>
					<p className="text-gray-500 text-sm mt-1">or click to select file</p>
					<input
						ref={fileRef}
						type="file"
						accept=".json"
						className="hidden"
						onChange={(e) => {
							const f = e.target.files?.[0];
							if (f) handleFile(f);
						}}
					/>
				</div>

				<div className="flex items-center gap-4 my-6">
					<div className="flex-1 h-px bg-gray-700" />
					<span className="text-gray-500 text-sm">or</span>
					<div className="flex-1 h-px bg-gray-700" />
				</div>

				<button
					onClick={loadDemo}
					disabled={loading}
					className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg font-medium transition-colors"
				>
					{loading ? "Loading…" : "Load Demo Data"}
				</button>

				{error && (
					<div className="mt-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
						{error}
					</div>
				)}
			</div>
		</div>
	);
}
