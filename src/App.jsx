import { useState } from 'react';
import GameScreen from './GameScreen.jsx';
import StudioScreen from './StudioScreen.jsx';

export default function App() {
	const [screen, setScreen] = useState('game');
	const [result, setResult] = useState({ outcome: 'LOSE', score: 0 });
	const [runId, setRunId] = useState(0);

	function finishRun(outcome, score) {
		setResult({ outcome, score });
		setScreen('studio');
	}

	function playAgain() {
		setRunId((id) => id + 1);
		setScreen('game');
	}

	return (
		<main
			className='overflow-hidden rounded-3xl bg-kiosk shadow-2xl ring-1 ring-accent/20'
			style={{
				height: 720,
				width: 1280,
			}}
		>
			{screen === 'game' ? (
				<GameScreen
					key={runId}
					onFinish={finishRun}
				/>
			) : (
				<StudioScreen
					outcome={result.outcome}
					score={result.score}
					onPlayAgain={playAgain}
				/>
			)}
		</main>
	);
}
