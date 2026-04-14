import { useState, useMemo } from "react";

// ── Custom sorted tooltip ────────────────────────────────────────────────────

interface TooltipPayloadItem {
	dataKey: string;
	name: string;
	value: number;
	color: string;
}

interface SortedTooltipProps {
	active?: boolean;
	payload?: TooltipPayloadItem[];
	label?: string;
	nameMap: Map<string, string>;
}

export function SortedTooltip({ active, payload, label, nameMap }: SortedTooltipProps) {
	if (!active || !payload?.length) return null;

	const sorted = [...payload]
		.filter((p) => p.value > 0)
		.sort((a, b) => b.value - a.value);

	if (sorted.length === 0) return null;

	return (
		<div
			style={{
				backgroundColor: "#1f2937",
				border: "1px solid #374151",
				borderRadius: 8,
				padding: "8px 12px",
				fontSize: 12,
			}}
		>
			<p style={{ color: "#f9fafb", marginBottom: 6, fontWeight: 600 }}>{label}</p>
			{sorted.map((item) => (
				<div
					key={item.dataKey}
					style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}
				>
					<span
						style={{
							width: 8,
							height: 8,
							borderRadius: "50%",
							backgroundColor: item.color,
							flexShrink: 0,
						}}
					/>
					<span style={{ color: "#9ca3af", flex: 1 }}>
						{nameMap.get(item.dataKey) ?? item.name}
					</span>
					<span style={{ color: "#f9fafb", paddingLeft: 16, fontWeight: 500 }}>
						{item.value}
					</span>
				</div>
			))}
		</div>
	);
}

// ── Legend toggle hook ───────────────────────────────────────────────────────

export function useLegendToggle(externalHidden?: Set<string>) {
	const [hidden, setHidden] = useState<Set<string>>(new Set());

	function toggle(key: string) {
		setHidden((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	const effectiveHidden = useMemo(() => {
		if (!externalHidden || externalHidden.size === 0) return hidden;
		const merged = new Set(hidden);
		for (const k of externalHidden) merged.add(k);
		return merged;
	}, [hidden, externalHidden]);

	function legendFormatter(value: string, nameMap: Map<string, string>) {
		const name = nameMap.get(value) ?? value;
		return (
			<span
				style={{ color: effectiveHidden.has(value) ? "#6b7280" : "#d1d5db", cursor: "pointer" }}
			>
				{effectiveHidden.has(value) ? <s>{name}</s> : name}
			</span>
		);
	}

	function legendClick(data: { dataKey?: string | number | ((obj: unknown) => unknown) }) {
		if (typeof data.dataKey === "string") toggle(data.dataKey);
	}

	return { hidden: effectiveHidden, legendFormatter, legendClick };
}
