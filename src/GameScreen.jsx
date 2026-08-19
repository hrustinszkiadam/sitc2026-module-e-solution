import { useEffect, useRef, useState } from 'react';
import { BASE_LAYOUT, PEDESTRIAN_PATH_CATALOGUE } from './assets/module-e/layout.js';

const MOVES = {
	arrowup: [-1, 0],
	arrowdown: [1, 0],
	arrowleft: [0, -1],
	arrowright: [0, 1],
	w: [-1, 0],
	s: [1, 0],
	a: [0, -1],
	d: [0, 1],
};

const LEGEND = [
	['🛵', 'You — e-bike'],
	['🚶', 'Pedestrian — collision ends the run'],
	['🔋', 'Energy pack — +25 energy'],
	['⚡', 'Boost pack — +40 energy'],
	['🕳️', 'Pothole — −25 energy, −30 score'],
	['🏪', 'Battery Swap Cabinet — goal'],
	['🏢', 'Obstacle — blocked'],
];

function sample(list, count) {
	return [...list].sort(() => Math.random() - 0.5).slice(0, count);
}

function findCells(type) {
	const cells = [];
	BASE_LAYOUT.forEach((row, r) => row.forEach((cell, c) => cell === type && cells.push({ r, c })));
	return cells;
}

function createRun() {
	const roads = findCells('ROAD');
	const packCells = sample(roads, 4);
	const boostIndex = Math.floor(Math.random() * 4);
	const taken = packCells.map(({ r, c }) => `${r},${c}`);

	return {
		packs: packCells.map((cell, i) => ({ ...cell, boost: i === boostIndex })),
		potholes: sample(
			roads.filter(({ r, c }) => !taken.includes(`${r},${c}`)),
			2
		),
		peds: sample(PEDESTRIAN_PATH_CATALOGUE, 2).map((path) => ({
			path,
			index: Math.floor(Math.random() * path.length),
			dir: Math.random() < 0.5 ? 1 : -1,
		})),
	};
}

export default function GameScreen({ onFinish }) {
	const [run] = useState(createRun);
	const [packs, setPacks] = useState(run.packs);
	const [potholes, setPotholes] = useState(run.potholes);
	const [peds, setPeds] = useState(run.peds);
	const [player, setPlayer] = useState(() => findCells('SPAWN')[0]);
	const [energy, setEnergy] = useState(100);
	const [status, setStatus] = useState('READY');
	const [collected, setCollected] = useState({ normal: 0, boost: false });
	const [holesHit, setHolesHit] = useState(0);
	const [endMessage, setEndMessage] = useState('');
	const startedAt = useRef(0);
	const finished = useRef(false);

	const liveScore = Math.max(
		0,
		collected.normal * 100 + (collected.boost ? 150 : 0) + energy * 2 - holesHit * 30
	);

	function finish(outcome, cause, snapshot) {
		if (finished.current) return;
		finished.current = true;
		setStatus('ENDED');

		const elapsed = Math.floor((Date.now() - startedAt.current) / 1000);
		const timeBonus = outcome === 'WIN' ? Math.max(0, 60 - elapsed) * 5 : 0;
		const score = Math.max(
			0,
			snapshot.normal * 100 +
				(snapshot.boost ? 150 : 0) +
				snapshot.energy * 2 +
				timeBonus -
				(cause === 'COLLISION' ? 200 : 0) -
				snapshot.holes * 30
		);

		if (outcome === 'WIN') {
			onFinish('WIN', score);
			return;
		}

		setEndMessage(
			cause === 'COLLISION'
				? 'You hit a pedestrian — the run ended.'
				: 'Battery empty — you never reached the cabinet.'
		);
		setTimeout(() => onFinish('LOSE', score), 2600);
	}

	useEffect(() => {
		function handleKey(event) {
			const move = MOVES[event.key.toLowerCase()];
			if (!move || status === 'ENDED') return;
			event.preventDefault();

			if (status === 'READY') {
				startedAt.current = Date.now();
				setStatus('RUNNING');
			}

			const r = player.r + move[0];
			const c = player.c + move[1];
			const target = BASE_LAYOUT[r]?.[c];
			if (!target || target === 'OBSTACLE') return;
			setPlayer({ r, c });

			let nextEnergy = energy;
			let next = { ...collected };
			let nextHoles = holesHit;

			const pack = packs.find((p) => p.r === r && p.c === c);
			if (pack) {
				nextEnergy = Math.min(100, nextEnergy + (pack.boost ? 40 : 25));
				next = pack.boost ? { ...next, boost: true } : { ...next, normal: next.normal + 1 };
				setPacks((list) => list.filter((p) => p !== pack));
				setCollected(next);
			}

			const hole = potholes.find((p) => p.r === r && p.c === c);
			if (hole) {
				nextEnergy = Math.max(0, nextEnergy - 25);
				nextHoles += 1;
				setPotholes((list) => list.filter((p) => p !== hole));
				setHolesHit(nextHoles);
			}
			setEnergy(nextEnergy);

			const snapshot = { energy: nextEnergy, normal: next.normal, boost: next.boost, holes: nextHoles };
			if (target === 'CABINET' && nextEnergy > 0) finish('WIN', null, snapshot);
			else if (nextEnergy === 0) finish('LOSE', 'ENERGY', snapshot);
		}

		window.addEventListener('keydown', handleKey);
		return () => window.removeEventListener('keydown', handleKey);
	});

	useEffect(() => {
		if (status !== 'RUNNING') return;
		const drain = setInterval(() => setEnergy((value) => Math.max(0, value - 15)), 1000);
		const walk = setInterval(() => {
			setPeds((list) =>
				list.map((ped) => {
					const step = ped.index + ped.dir;
					const dir = step < 0 || step >= ped.path.length ? -ped.dir : ped.dir;
					return { ...ped, index: ped.index + dir, dir };
				})
			);
		}, 600);

		return () => {
			clearInterval(drain);
			clearInterval(walk);
		};
	}, [status]);

	useEffect(() => {
		if (status !== 'RUNNING') return;
		const snapshot = { energy, normal: collected.normal, boost: collected.boost, holes: holesHit };
		const hit = peds.some((ped) => ped.path[ped.index].r === player.r && ped.path[ped.index].c === player.c);
		if (hit) finish('LOSE', 'COLLISION', snapshot);
		else if (energy === 0) finish('LOSE', 'ENERGY', snapshot);
	});

	function cellContent(r, c) {
		if (player.r === r && player.c === c) return '🛵';
		if (peds.some((ped) => ped.path[ped.index].r === r && ped.path[ped.index].c === c)) return '🚶';
		const pack = packs.find((p) => p.r === r && p.c === c);
		if (pack) return pack.boost ? '⚡' : '🔋';
		if (potholes.some((p) => p.r === r && p.c === c)) return '🕳️';
		if (BASE_LAYOUT[r][c] === 'CABINET') return '🏪';
		if (BASE_LAYOUT[r][c] === 'OBSTACLE') return '🏢';
		return '';
	}

	return (
		<div className="flex h-full flex-col gap-4 p-6">
			<header className="flex items-center justify-between rounded-2xl bg-panel/70 px-6 py-3 ring-1 ring-accent/25">
				<div>
					<p className="text-xs tracking-[0.4em] text-accent">SWAPLOOP</p>
					<h1 className="text-2xl font-bold">ChargeRun</h1>
				</div>
				<div className="flex items-center gap-10">
					<div className="w-64">
						<div className="mb-1 flex justify-between text-sm">
							<span className="text-white/60">Energy</span>
							<span className="font-semibold">{energy}/100</span>
						</div>
						<div className="h-3 overflow-hidden rounded-full bg-black/40">
							<div
								className="h-full rounded-full bg-gradient-to-r from-accent to-emerald-300 transition-all"
								style={{ width: `${energy}%` }}
							/>
						</div>
					</div>
					<div className="text-right">
						<p className="text-sm text-white/60">Score</p>
						<p className="text-3xl font-bold text-accent">{liveScore}</p>
					</div>
				</div>
			</header>

			<div className="flex min-h-0 flex-1 gap-4">
				<div className="relative flex-1 rounded-2xl bg-panel/40 p-4 ring-1 ring-white/10">
					<div
						className="grid h-full w-full gap-1"
						style={{ gridTemplateColumns: `repeat(${BASE_LAYOUT[0].length}, 1fr)` }}
					>
						{BASE_LAYOUT.flatMap((row, r) =>
							row.map((type, c) => (
								<div
									key={`${r},${c}`}
									className={`flex items-center justify-center rounded-lg text-2xl ${
										type === 'OBSTACLE'
											? 'bg-slate-900/80 ring-1 ring-white/5'
											: type === 'CABINET'
												? 'bg-accent/25 ring-2 ring-accent'
												: 'bg-white/5 ring-1 ring-white/10'
									}`}
								>
									{cellContent(r, c)}
								</div>
							))
						)}
					</div>

					{status === 'READY' && (
						<p className="absolute inset-x-0 bottom-7 text-center text-lg font-semibold text-accent drop-shadow-lg">
							Press Arrow keys or WASD to start
						</p>
					)}

					{endMessage && (
						<div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/75">
							<div className="rounded-2xl bg-panel px-10 py-6 text-center ring-1 ring-rose-400/50">
								<p className="text-3xl font-bold text-rose-300">Run ended</p>
								<p className="mt-2 text-white/80">{endMessage}</p>
							</div>
						</div>
					)}
				</div>

				<aside className="w-72 rounded-2xl bg-panel/60 p-4 ring-1 ring-white/10">
					<h2 className="mb-3 text-xs font-semibold tracking-[0.3em] text-accent">LEGEND</h2>
					<ul className="space-y-3 text-sm text-white/80">
						{LEGEND.map(([icon, label]) => (
							<li key={label} className="flex items-center gap-3">
								<span className="text-xl">{icon}</span>
								{label}
							</li>
						))}
					</ul>
				</aside>
			</div>
		</div>
	);
}
