import { useEffect, useState, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { MobileControls } from './mobile/MobileControls.jsx'
import { LoadingScreen } from './LoadingScreen.jsx'
import HomePage from './HomePage.jsx'
import GameUI from './GameUI.jsx'
import GameReadyCheck from './GameReadyCheck.jsx'
import { useGameManager } from './gameManager.js'

// The 3D game (three.js, R3F, post-processing, models) is split into its own
// chunk so the homepage does not wait for it. It is fetched in the background
// once the homepage is idle, so it is usually ready by the time a race starts.
const loadGameCanvas = () => import('./WebGPUCanvas.jsx')
const WebGPUCanvas = lazy(() => loadGameCanvas().then((module) => ({ default: module.WebGPUCanvas })))

if ('requestIdleCallback' in window) {
  window.requestIdleCallback(loadGameCanvas, { timeout: 3000 })
} else {
  setTimeout(loadGameCanvas, 2000)
}

const Root = () => {
  // Individual selectors so Root does not re-render on every per-frame timer update
  const showHomepage = useGameManager((state) => state.showHomepage);
  const startGame = useGameManager((state) => state.startGame);
  const startCountdown = useGameManager((state) => state.startCountdown);
  const gameStarted = useGameManager((state) => state.gameStarted);

  // Initialize audio context on user interaction
  useEffect(() => {
    // Create a function to initialize audio
    const initAudio = () => {
      try {
        // Create audio context to unlock audio on iOS/Safari
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          const audioCtx = new AudioContext();
          // Create and play a silent buffer to unlock audio
          const buffer = audioCtx.createBuffer(1, 1, 22050);
          const source = audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(audioCtx.destination);
          source.start(0);
          
          // Resume audio context if suspended
          if (audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
          
          console.log('Audio initialized');
        }
      } catch (e) {
        console.warn('Web Audio API not supported');
      }
      
      // Remove event listeners once audio is initialized
      document.removeEventListener('click', initAudio);
      document.removeEventListener('touchstart', initAudio);
      document.removeEventListener('keydown', initAudio);
    };
    
    // Add event listeners for user interaction
    document.addEventListener('click', initAudio);
    document.addEventListener('touchstart', initAudio);
    document.addEventListener('keydown', initAudio);
    
    return () => {
      // Clean up listeners
      document.removeEventListener('click', initAudio);
      document.removeEventListener('touchstart', initAudio);
      document.removeEventListener('keydown', initAudio);
    };
  }, []);

  const handleStartGame = () => {
    startGame(false); // Regular mode
    setTimeout(() => {
      startCountdown(); // Start the countdown after state update completes
    }, 100);
  };

  const handleTimeTrial = () => {
    startGame(true); // Time Trial mode
    setTimeout(() => {
      startCountdown(); // Start the countdown after state update completes
    }, 100);
  };

  return (
    <>
      {showHomepage ? (
        <HomePage onStartGame={handleStartGame} onTimeTrial={handleTimeTrial} />
      ) : (
        <div className='canvas-container'>
          <MobileControls />
          <Suspense fallback={false}>
            <WebGPUCanvas />
          </Suspense>
          {/* Always show LoadingScreen initially; it will handle its own visibility */}
          <LoadingScreen />
          {/* Only show GameUI when game has actually started */}
          {gameStarted && <GameUI />}
          {/* Safety mechanism to ensure game starts */}
          <GameReadyCheck />
          <div className="version">v0.4.0</div>
        </div>
      )}
    </>
  );
};

createRoot(document.getElementById('root')).render(<Root />)
