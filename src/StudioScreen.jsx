import { useEffect, useRef, useState } from 'react';

const CARD = { width: 960, height: 540 };
const SIGNATURE_BOX = { x: 0, y: 358, width: 960, height: 120 };
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const NAME_ERROR = 'Please enter a display name';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
	timeZone: 'Asia/Shanghai',
	year: 'numeric',
	month: 'numeric',
	day: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hour12: false,
});

export default function StudioScreen({ outcome, score, onPlayAgain }) {
	const canvasRef = useRef(null);
	const drawing = useRef(false);
	const [name, setName] = useState(() => localStorage.getItem('swaploop-name') ?? '');
	const [background, setBackground] = useState(null);
	const [strokes, setStrokes] = useState([]);
	const [overlay, setOverlay] = useState(null);
	const [fontsReady, setFontsReady] = useState(false);
	const [error, setError] = useState('');
	const [printSrc, setPrintSrc] = useState('');
	const [stamp] = useState(() => dateFormatter.format(new Date()));

	useEffect(() => {
		const image = new Image();
		image.src = '/assets/module-e/charge-cards/charge-card-overlay.png';
		image.onload = () => setOverlay(image);
	}, []);

	useEffect(() => {
		Promise.all([
			document.fonts.load('400 28px Inter'),
			document.fonts.load('600 32px Inter'),
			document.fonts.load('700 128px Inter'),
		]).then(() => setFontsReady(true));
	}, []);

	useEffect(() => {
		const context = canvasRef.current.getContext('2d');
		context.clearRect(0, 0, CARD.width, CARD.height);

		if (background) {
			context.drawImage(background, 0, 0, CARD.width, CARD.height);
		} else {
			const gradient = context.createLinearGradient(0, 0, CARD.width, CARD.height);
			gradient.addColorStop(0, '#0b4f9e');
			gradient.addColorStop(1, '#12b58c');
			context.fillStyle = gradient;
			context.fillRect(0, 0, CARD.width, CARD.height);
		}

		if (overlay) context.drawImage(overlay, 0, 0, CARD.width, CARD.height);

		context.save();
		context.beginPath();
		context.rect(SIGNATURE_BOX.x, SIGNATURE_BOX.y, SIGNATURE_BOX.width, SIGNATURE_BOX.height);
		context.clip();
		context.strokeStyle = '#FFFFFF';
		context.lineWidth = 3;
		context.lineCap = 'round';
		context.lineJoin = 'round';
		strokes.forEach((stroke) => {
			context.beginPath();
			stroke.forEach((point, i) => (i ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y)));
			context.stroke();
		});
		context.restore();

		context.textBaseline = 'top';
		context.fillStyle = '#FFFFFF';

		context.font = '400 28px Inter, sans-serif';
		context.textAlign = 'right';
		context.fillText(name.trim(), 927, 55);

		context.textAlign = 'center';
		context.font = '600 32px Inter, sans-serif';
		context.fillStyle = outcome === 'WIN' ? '#91FF89' : '#FF8989';
		context.fillText(outcome === 'WIN' ? 'SAFE ARRIVAL / 平安抵达' : 'RUN ENDED / 比赛结束', 480, 135);

		context.fillStyle = '#FFFFFF';
		context.font = '700 128px Inter, sans-serif';
		context.fillText(String(score), 480, 185);

		context.textAlign = 'left';
		context.font = '400 16px Inter, sans-serif';
		context.fillText(stamp, 50, 500);
	}, [name, background, strokes, overlay, fontsReady, outcome, score, stamp]);

	function applyFile(file) {
		if (!ALLOWED_TYPES.includes(file.type)) {
			setError('Only JPEG, PNG or WebP images are accepted.');
			return;
		}
		if (file.size > 5 * 1024 * 1024) {
			setError('The image must not be larger than 5 MB.');
			return;
		}

		const image = new Image();
		image.src = URL.createObjectURL(file);
		image.onload = () => {
			if (image.width !== CARD.width || image.height !== CARD.height) {
				setError('The background must be exactly 960×540 pixels.');
				return;
			}
			setError('');
			setBackground(image);
		};
	}

	useEffect(() => {
		function onDragOver(event) {
			event.preventDefault();
		}
		function onDrop(event) {
			event.preventDefault();
			const file = event.dataTransfer.files[0];
			if (file) applyFile(file);
		}

		window.addEventListener('dragover', onDragOver);
		window.addEventListener('drop', onDrop);
		return () => {
			window.removeEventListener('dragover', onDragOver);
			window.removeEventListener('drop', onDrop);
		};
	}, []);

	function toCardPoint(event) {
		const rect = canvasRef.current.getBoundingClientRect();
		return {
			x: ((event.clientX - rect.left) / rect.width) * CARD.width,
			y: ((event.clientY - rect.top) / rect.height) * CARD.height,
		};
	}

	function startStroke(event) {
		const point = toCardPoint(event);
		if (point.y < SIGNATURE_BOX.y || point.y > SIGNATURE_BOX.y + SIGNATURE_BOX.height) return;
		drawing.current = true;
		setStrokes((list) => [...list, [point]]);
	}

	function extendStroke(event) {
		if (!drawing.current) return;
		const point = toCardPoint(event);
		setStrokes((list) => [...list.slice(0, -1), [...list[list.length - 1], point]]);
	}

	function checkReady() {
		if (!name.trim()) {
			setError(NAME_ERROR);
			return false;
		}
		if (!strokes.length) {
			setError('Please sign inside the box');
			return false;
		}
		setError('');
		localStorage.setItem('swaploop-name', name.trim());
		return true;
	}

	function toBlob() {
		return new Promise((resolve) => canvasRef.current.toBlob(resolve, 'image/png'));
	}

	async function download() {
		if (!checkReady()) return;
		const url = URL.createObjectURL(await toBlob());
		const link = document.createElement('a');
		link.href = url;
		link.download = 'chargerun-charge-card.png';
		link.click();
		URL.revokeObjectURL(url);
	}

	async function share() {
		if (!checkReady()) return;
		const file = new File([await toBlob()], 'chargerun-charge-card.png', { type: 'image/png' });
		if (!navigator.canShare?.({ files: [file] })) {
			setError('Sharing is not supported on this device.');
			return;
		}
		await navigator.share({ files: [file], title: 'SwapLoop ChargeRun', text: 'SwapLoop ChargeRun' });
	}

	function print() {
		if (!checkReady()) return;
		setPrintSrc(canvasRef.current.toDataURL('image/png'));
	}

	useEffect(() => {
		if (printSrc) window.print();
	}, [printSrc]);

	return (
		<div className="flex h-full gap-5 p-6">
			<section className="flex flex-1 flex-col gap-3">
				<div>
					<p className="text-xs tracking-[0.4em] text-accent">SWAPLOOP</p>
					<h1 className="text-2xl font-bold">
						Charge Card studio —{' '}
						<span className={outcome === 'WIN' ? 'text-emerald-300' : 'text-rose-300'}>
							{outcome === 'WIN' ? 'SAFE ARRIVAL' : 'RUN ENDED'}
						</span>
					</h1>
				</div>
				<canvas
					ref={canvasRef}
					width={CARD.width}
					height={CARD.height}
					className="w-[860px] cursor-crosshair rounded-2xl ring-1 ring-white/15"
					onMouseDown={startStroke}
					onMouseMove={extendStroke}
					onMouseUp={() => (drawing.current = false)}
					onMouseLeave={() => (drawing.current = false)}
				/>
				<p className="text-sm text-white/50">
					Sign with the mouse inside the signature box, or drop an image anywhere to set the background.
				</p>
			</section>

			<aside className="flex w-80 flex-col gap-3 rounded-2xl bg-panel/60 p-4 ring-1 ring-white/10">
				<label className="text-sm text-white/70">
					Display name
					<input
						value={name}
						onChange={(event) => setName(event.target.value)}
						placeholder="Your name"
						className={`mt-1 w-full rounded-lg bg-black/30 px-3 py-2 text-white outline-none ring-1 ${
							error === NAME_ERROR ? 'ring-rose-400' : 'ring-white/15 focus:ring-accent'
						}`}
					/>
				</label>

				<label className="text-sm text-white/70">
					Upload background
					<input
						type="file"
						accept="image/jpeg,image/png,image/webp"
						onChange={(event) => event.target.files[0] && applyFile(event.target.files[0])}
						className="mt-1 w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-accent/20 file:px-3 file:py-1.5 file:text-accent"
					/>
				</label>

				{error && <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-300">{error}</p>}

				<button
					onClick={() => setBackground(null)}
					className="rounded-lg bg-white/10 py-2 text-sm hover:bg-white/15"
				>
					Reset background
				</button>
				<button
					onClick={() => setStrokes([])}
					className="rounded-lg bg-white/10 py-2 text-sm hover:bg-white/15"
				>
					Clear signature
				</button>

				<div className="mt-auto flex flex-col gap-2">
					<button onClick={download} className="rounded-lg bg-accent py-2 font-semibold text-kiosk">
						Download
					</button>
					<button onClick={share} className="rounded-lg bg-accent/80 py-2 font-semibold text-kiosk">
						Share
					</button>
					<button onClick={print} className="rounded-lg bg-accent/60 py-2 font-semibold text-kiosk">
						Print
					</button>
					<button
						onClick={onPlayAgain}
						className="rounded-lg py-2 font-semibold text-accent ring-1 ring-accent/50 hover:bg-accent/10"
					>
						Play again
					</button>
				</div>
			</aside>

			{printSrc && (
				<div id="print-area">
					<img src={printSrc} alt="Charge Card" />
				</div>
			)}
		</div>
	);
}
