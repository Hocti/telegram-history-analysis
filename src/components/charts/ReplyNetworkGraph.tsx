import { useState, useMemo, useEffect, useRef } from "react";

const COLORS = [
	"#60a5fa",
	"#34d399",
	"#f87171",
	"#fbbf24",
	"#a78bfa",
	"#fb923c",
	"#38bdf8",
	"#4ade80",
	"#f472b6",
	"#e879f9",
];

const MIN_R = 4;
const MAX_R = 12;
const SIM_W = 800;
const SIM_H = 560;

interface Props {
	replyMatrix: Map<string, Map<string, number>>;
	monthlyReplyMatrix: Map<string, Map<string, Map<string, number>>>;
	users: Map<string, string>; // userId → userName
	allMonths: string[];
	userTotals: Map<string, number>; // userId → all-time message count
	selectedUsers?: Set<string>;
	expanded?: boolean;
}

type EdgeType = "mutual" | "asymmetric" | "one-sided";

interface SimEdge {
	si: number; // source node index
	ti: number; // target node index
	ab: number; // replies si → ti
	ba: number; // replies ti → si
	total: number;
	type: EdgeType;
	heavyIsSource: boolean; // which end of the taper is thick
}

// Estimate number of weeks covered by the selected period
function numWeeksInPeriod(selectedMonth: string | null, allMonths: string[]): number {
	if (!selectedMonth) return Math.max(1, allMonths.length) * (365 / 12 / 7);
	if (/^\d{4}-\d{2}$/.test(selectedMonth)) return 365 / 12 / 7; // calendar month ≈ 4.33 weeks
	if (/Q\d/.test(selectedMonth)) return 13; // quarter ≈ 13 weeks
	if (/^\d{4}$/.test(selectedMonth)) return 52; // year ≈ 52 weeks
	return 365 / 12 / 7; // fallback
}

/**
 * Edge quality score in [0, 1].
 *
 * Two independent factors:
 *   S (symmetry)  = min(ab, ba) / max(ab, ba)   — 1 = perfectly balanced, 0 = one-sided
 *   V (volume)    = min(1, max(ab, ba) / numWeeks) — 1 = heavy side replies ≥ once/week
 *
 * Combined:
 *   Q = 0.5 + (S − 0.5) × V
 *
 * Boundary cases:
 *   V=1, S=1  → Q=1.0  → #ffffff  (mutual AND high-volume: best)
 *   V=1, S=0  → Q=0.0  → #000000  (one-sided AND high-volume: worst)
 *   V→0, any S → Q→0.5 → #808080  (low volume: neutral grey)
 */
function edgeQuality(ab: number, ba: number, numWeeks: number): number {
	const heavy = Math.max(ab, ba);
	if (heavy === 0) return 0.5;
	const S = Math.min(ab, ba) / heavy;
	const V = Math.min(1, heavy / numWeeks);
	return 0.5 + (S - 0.5) * V;
}

function qualityColor(q: number): string {
	const v = Math.round(Math.max(0, Math.min(1, q)) * 255);
	return `rgb(${v},${v},${v})`;
}

function getMatrix(
	monthly: Map<string, Map<string, Map<string, number>>>,
	allTime: Map<string, Map<string, number>>,
	month: string | null,
): Map<string, Map<string, number>> {
	return month ? (monthly.get(month) ?? new Map()) : allTime;
}

function buildEdges(nodeIds: string[], matrix: Map<string, Map<string, number>>): SimEdge[] {
	const edges: SimEdge[] = [];
	for (let i = 0; i < nodeIds.length; i++) {
		for (let j = i + 1; j < nodeIds.length; j++) {
			const ab = matrix.get(nodeIds[i])?.get(nodeIds[j]) ?? 0;
			const ba = matrix.get(nodeIds[j])?.get(nodeIds[i]) ?? 0;
			if (ab === 0 && ba === 0) continue;

			let type: EdgeType;
			let heavyIsSource: boolean;

			if (ba === 0) {
				type = "one-sided";
				heavyIsSource = true;
			} else if (ab === 0) {
				type = "one-sided";
				heavyIsSource = false;
			} else {
				const ratio = Math.min(ab, ba) / Math.max(ab, ba);
				type = ratio >= 0.2 ? "mutual" : "asymmetric";
				heavyIsSource = ab >= ba;
			}

			edges.push({ si: i, ti: j, ab, ba, total: ab + ba, type, heavyIsSource });
		}
	}
	return edges;
}

// Spring-repulsion force simulation, runs to convergence then freezes
function simulate(n: number, edges: SimEdge[], radii: number[]): { x: number; y: number }[] {
	if (n === 0) return [];
	if (n === 1) return [{ x: SIM_W / 2, y: SIM_H / 2 }];

	const pos = Array.from({ length: n }, (_, i) => {
		const angle = (2 * Math.PI * i) / n;
		const r = Math.min(SIM_W, SIM_H) * 0.32;
		return {
			x: SIM_W / 2 + r * Math.cos(angle),
			y: SIM_H / 2 + r * Math.sin(angle),
			vx: 0,
			vy: 0,
		};
	});

	for (let iter = 0; iter < 300; iter++) {
		const cool = Math.pow(1 - iter / 300, 1.5);

		// Repulsion between every pair of nodes
		for (let i = 0; i < n; i++) {
			for (let j = i + 1; j < n; j++) {
				const dx = pos[j].x - pos[i].x;
				const dy = pos[j].y - pos[i].y;
				const d2 = dx * dx + dy * dy || 0.01;
				const d = Math.sqrt(d2);
				const f = 7000 / d2;
				const fx = (f * dx) / d;
				const fy = (f * dy) / d;
				pos[i].vx -= fx;
				pos[i].vy -= fy;
				pos[j].vx += fx;
				pos[j].vy += fy;
			}
		}

		// Spring attraction along edges (stronger edge = tighter spring)
		for (const e of edges) {
			const dx = pos[e.ti].x - pos[e.si].x;
			const dy = pos[e.ti].y - pos[e.si].y;
			const d = Math.sqrt(dx * dx + dy * dy) || 0.1;
			const str = Math.log(e.total + 1) * 0.1;
			const fx = (str * dx) / d;
			const fy = (str * dy) / d;
			pos[e.si].vx += fx;
			pos[e.si].vy += fy;
			pos[e.ti].vx -= fx;
			pos[e.ti].vy -= fy;
		}

		// Weak pull toward canvas center so graph doesn't drift
		for (const p of pos) {
			p.vx += (SIM_W / 2 - p.x) * 0.006;
			p.vy += (SIM_H / 2 - p.y) * 0.006;
		}

		// Integrate + damp + clamp
		for (let i = 0; i < n; i++) {
			const p = pos[i];
			const pad = radii[i] + 20;
			p.x += p.vx * cool;
			p.y += p.vy * cool;
			p.vx *= 0.85;
			p.vy *= 0.85;
			p.x = Math.max(pad, Math.min(SIM_W - pad, p.x));
			p.y = Math.max(pad, Math.min(SIM_H - pad, p.y));
		}
	}

	// Scale positions outward from center by 1.7× so nodes fill the canvas
	const cx = SIM_W / 2;
	const cy = SIM_H / 2;
	return pos.map((p, i) => {
		const pad = radii[i] + 20;
		return {
			x: Math.max(pad, Math.min(SIM_W - pad, cx + (p.x - cx) * 1.7)),
			y: Math.max(pad, Math.min(SIM_H - pad, cy + (p.y - cy) * 1.7)),
		};
	});
}


export function ReplyNetworkGraph({
	replyMatrix,
	monthlyReplyMatrix,
	users,
	allMonths,
	userTotals,
	selectedUsers,
	expanded,
}: Props) {
	const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
	const numWeeks = numWeeksInPeriod(selectedMonth, allMonths);
	const [hoveredEdge, setHoveredEdge] = useState<(SimEdge & { midX: number; midY: number }) | null>(
		null,
	);

	useEffect(() => {
		setSelectedMonth((prev) => (prev && allMonths.includes(prev) ? prev : null));
	}, [allMonths]);

	const allUserIds = useMemo(() => Array.from(users.keys()), [users]);

	const nodeIds = useMemo(
		() => (selectedUsers ? allUserIds.filter((uid) => selectedUsers.has(uid)) : allUserIds),
		[allUserIds, selectedUsers],
	);

	// Color index matches Dashboard + other charts (insertion order)
	const colorMap = useMemo(
		() => new Map(allUserIds.map((uid, i) => [uid, COLORS[i % COLORS.length]])),
		[allUserIds],
	);

	const nodeRadii = useMemo(() => {
		const maxTotal = Math.max(...nodeIds.map((uid) => userTotals.get(uid) ?? 0), 1);
		return nodeIds.map((uid) => {
			const t = userTotals.get(uid) ?? 0;
			return MIN_R + Math.sqrt(t / maxTotal) * (MAX_R - MIN_R);
		});
	}, [nodeIds, userTotals]);

	// Simulation uses all-time edges so positions only reset when nodes change
	const simulatedPositions = useMemo(() => {
		const allTimeEdges = buildEdges(nodeIds, replyMatrix);
		return simulate(nodeIds.length, allTimeEdges, nodeRadii);
	}, [nodeIds, nodeRadii, replyMatrix]);

	// Display edges reflect the selected month filter
	const edges = useMemo(() => {
		const matrix = getMatrix(monthlyReplyMatrix, replyMatrix, selectedMonth);
		return buildEdges(nodeIds, matrix);
	}, [replyMatrix, monthlyReplyMatrix, selectedMonth, nodeIds]);

	// Draggable positions — seeded from simulation, then mutated by drag
	const [positions, setPositions] = useState<{ x: number; y: number }[]>([]);
	useEffect(() => {
		setPositions(simulatedPositions);
	}, [simulatedPositions]);

	const svgRef = useRef<SVGSVGElement>(null);
	const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

	// Release drag if mouse leaves window
	useEffect(() => {
		if (draggingIdx === null) return;
		const onUp = () => setDraggingIdx(null);
		window.addEventListener("mouseup", onUp);
		return () => window.removeEventListener("mouseup", onUp);
	}, [draggingIdx]);

	function toSVGCoords(clientX: number, clientY: number) {
		const svg = svgRef.current;
		if (!svg) return { x: 0, y: 0 };
		const pt = svg.createSVGPoint();
		pt.x = clientX;
		pt.y = clientY;
		const inv = svg.getScreenCTM()!.inverse();
		return pt.matrixTransform(inv);
	}

	function handleNodeMouseDown(e: React.MouseEvent, idx: number) {
		e.preventDefault();
		e.stopPropagation();
		setDraggingIdx(idx);
	}

	function handleSVGMouseMove(e: React.MouseEvent<SVGSVGElement>) {
		if (draggingIdx === null) return;
		const { x, y } = toSVGCoords(e.clientX, e.clientY);
		const pad = nodeRadii[draggingIdx] + 20;
		setPositions((prev) =>
			prev.map((p, i) =>
				i === draggingIdx
					? { x: Math.max(pad, Math.min(SIM_W - pad, x)), y: Math.max(pad, Math.min(SIM_H - pad, y)) }
					: p,
			),
		);
	}

	const shortName = (uid: string) => {
		const name = users.get(uid) ?? uid;
		return name.length > 12 ? name.slice(0, 11) + "…" : name;
	};

	const isEmpty = edges.length === 0 && nodeIds.length <= 1;

	return (
		<div className={`bg-gray-900 rounded-xl p-6 ${expanded ? "h-full flex flex-col" : ""}`}>
			{/* Header */}
			<div className="flex items-start justify-between gap-4 mb-4 flex-wrap flex-shrink-0">
				<div>
					<h2 className="text-lg font-semibold text-white">Reply Network</h2>
					<p className="text-gray-500 text-sm mt-0.5">
						Closer = stronger interaction · Thicker edge = more replies · Taper points from
						heavy replier to light replier
					</p>
				</div>
				<select
					value={selectedMonth ?? ""}
					onChange={(e) => setSelectedMonth(e.target.value || null)}
					className="bg-gray-800 border border-gray-700 text-gray-300 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500"
				>
					<option value="">All time</option>
					{allMonths.map((m) => (
						<option key={m} value={m}>
							{m}
						</option>
					))}
				</select>
			</div>

			{/* Graph */}
			<div className={`relative ${expanded ? "flex-1 min-h-0" : ""}`}>
				{isEmpty ? (
					<div className="flex items-center justify-center h-60 text-gray-600 text-sm">
						No reply interactions for this period
					</div>
				) : (
					<svg
						ref={svgRef}
						viewBox={`0 0 ${SIM_W} ${SIM_H}`}
						className="w-full"
						style={{ height: expanded ? "100%" : 480, cursor: draggingIdx !== null ? "grabbing" : "default" }}
						onMouseMove={handleSVGMouseMove}
						onMouseUp={() => setDraggingIdx(null)}
						onMouseLeave={() => { setDraggingIdx(null); setHoveredEdge(null); }}
					>
						{/* Edges — rendered below nodes */}
						{positions.length > 0 &&
							edges.map((e, idx) => {
								const p1 = positions[e.si];
								const p2 = positions[e.ti];
								if (!p1 || !p2) return null;
								const r1 = nodeRadii[e.si];
								const r2 = nodeRadii[e.ti];
								const dx = p2.x - p1.x;
								const dy = p2.y - p1.y;
								const len = Math.sqrt(dx * dx + dy * dy);
								if (len < r1 + r2 + 2) return null;

								const ux = dx / len;
								const uy = dy / len;
								const nx = -uy;
								const ny = ux;

								// Edge starts/ends at node boundaries
								const sx = p1.x + ux * r1;
								const sy = p1.y + uy * r1;
								const ex = p2.x - ux * r2;
								const ey = p2.y - uy * r2;

								// Taper: each end width = baseW × that_side / max_side
								// → naturally uniform when balanced, triangle when zero
								const baseW = Math.min(2, Math.sqrt(e.total) * 0.1875);
								const heavy = Math.max(e.ab, e.ba);
								const w1 = heavy > 0 ? baseW * (e.ab / heavy) : baseW;
								const w2 = heavy > 0 ? baseW * (e.ba / heavy) : baseW;

								const pts = [
									[sx + nx * w1, sy + ny * w1],
									[ex + nx * w2, ey + ny * w2],
									[ex - nx * w2, ey - ny * w2],
									[sx - nx * w1, sy - ny * w1],
								]
									.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
									.join(" ");

								const midX = (sx + ex) / 2;
								const midY = (sy + ey) / 2;
								const color = qualityColor(edgeQuality(e.ab, e.ba, numWeeks));

								return (
									<polygon
										key={idx}
										points={pts}
										fill={color}
										opacity={0.9}
										className="cursor-pointer"
										onMouseEnter={() => draggingIdx === null && setHoveredEdge({ ...e, midX, midY })}
										onMouseLeave={() => setHoveredEdge(null)}
									/>
								);
							})}

						{/* Nodes */}
						{positions.map((pos, i) => {
							const uid = nodeIds[i];
							if (!uid) return null;
							const r = nodeRadii[i];
							const color = colorMap.get(uid) ?? "#60a5fa";

							// Place label outward from the canvas center
							const angle = Math.atan2(pos.y - SIM_H / 2, pos.x - SIM_W / 2);
							const lx = pos.x + Math.cos(angle) * (r + 5);
							const ly = pos.y + Math.sin(angle) * (r + 13);
							const anchor =
								Math.abs(Math.cos(angle)) < 0.3
									? "middle"
									: Math.cos(angle) > 0
										? "start"
										: "end";

							return (
								<g key={uid}>
									<circle
										cx={pos.x} cy={pos.y} r={r}
										fill={color} opacity={0.9}
										style={{ cursor: draggingIdx === i ? "grabbing" : "grab" }}
										onMouseDown={(e) => handleNodeMouseDown(e, i)}
									/>
									<text
										x={lx}
										y={ly}
										textAnchor={anchor}
										fill="#9ca3af"
										fontSize={10}
										className="pointer-events-none select-none"
									>
										{shortName(uid)}
									</text>
								</g>
							);
						})}

						{/* Edge tooltip */}
						{hoveredEdge &&
							(() => {
								const sName =
									users.get(nodeIds[hoveredEdge.si]) ?? nodeIds[hoveredEdge.si];
								const tName =
									users.get(nodeIds[hoveredEdge.ti]) ?? nodeIds[hoveredEdge.ti];
								const lines = [
									`${sName} → ${tName}: ${hoveredEdge.ab}`,
									`${tName} → ${sName}: ${hoveredEdge.ba}`,
								];
								const bw = 220;
								const bh = 52;
								const bp = 8;
								let tx = hoveredEdge.midX + 12;
								let ty = hoveredEdge.midY - bh / 2;
								if (tx + bw > SIM_W) tx = hoveredEdge.midX - bw - 12;
								if (ty < 4) ty = 4;
								if (ty + bh > SIM_H - 4) ty = SIM_H - bh - 4;

								return (
									<g className="pointer-events-none">
										<rect
											x={tx}
											y={ty}
											width={bw}
											height={bh}
											rx={4}
											fill="#1f2937"
											stroke="#374151"
										/>
										{lines.map((l, li) => (
											<text
												key={li}
												x={tx + bp}
												y={ty + bp + 14 + li * 18}
												fill="#e5e7eb"
												fontSize={12}
											>
												{l}
											</text>
										))}
									</g>
								);
							})()}
					</svg>
				)}
			</div>

			{/* Legend */}
			<div className="flex items-center gap-4 mt-3 text-xs text-gray-500 flex-wrap flex-shrink-0">
				<span className="text-gray-600">Worst</span>
				<svg width={120} height={10}>
					<defs>
						<linearGradient id="quality-grad" x1="0" x2="1" y1="0" y2="0">
							<stop offset="0%" stopColor="#000000" />
							<stop offset="50%" stopColor="#808080" />
							<stop offset="100%" stopColor="#ffffff" />
						</linearGradient>
					</defs>
					<rect x={0} y={2} width={120} height={6} rx={1} fill="url(#quality-grad)" />
				</svg>
				<span className="text-gray-600">Best</span>
				<span className="ml-2 text-gray-700">· Edge tapers from heavy replier toward light replier · Node size = message count</span>
			</div>
		</div>
	);
}
