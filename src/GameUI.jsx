import { useEffect, useState, useRef } from "react";
import { useGameManager } from "./gameManager";
import { useGameStore } from "./store";
import gsap from "gsap";
import { useSettings } from "./settings";
import { kartSettings } from "./constants";
import "./GameUI.css";

const GameUI = () => {
  const isTimeTrial = useGameManager((state) => state.isTimeTrial);
  const gameStarted = useGameManager((state) => state.gameStarted);
  const gameOver = useGameManager((state) => state.gameOver);
  const currentLap = useGameManager((state) => state.currentLap);
  const bestLapTime = useGameManager((state) => state.bestLapTime);
  const formatTime = useGameManager((state) => state.formatTime);
  const returnToHomepage = useGameManager((state) => state.returnToHomepage);
  const totalLaps = useGameManager((state) => state.totalLaps);
  const lapTimes = useGameManager((state) => state.lapTimes);
  const raceNotice = useGameManager((state) => state.raceNotice);
  const racePosition = useGameManager((state) => state.racePosition);
  const records = useGameManager((state) => state.records);
  const newRecord = useGameManager((state) => state.newRecord);
  const restartRace = useGameManager((state) => state.restartRace);
  const paused = useGameManager((state) => state.paused);
  const setPaused = useGameManager((state) => state.setPaused);
  const applyVolume = useGameManager((state) => state.applyVolume);
  const quality = useSettings((state) => state.quality);
  const setQuality = useSettings((state) => state.setQuality);
  const volume = useSettings((state) => state.volume);
  const setVolume = useSettings((state) => state.setVolume);

  // The timers change every frame, so they are read on render instead of subscribed to.
  // The 100ms refresh interval below re-renders this component to show the latest values.
  const { currentLapTime, totalTime } = useGameManager.getState();

  const [showGameOver, setShowGameOver] = useState(false);

  // Force refresh for timer updates
  const [refreshKey, setRefreshKey] = useState(0);
  const intervalRef = useRef(null);

  const requestReset = useGameStore((state) => state.requestReset);

  const modeRecords = records[isTimeTrial ? "trial" : "regular"] || {};
  const racers = kartSettings.race.opponents + 1;
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const lapLabel = `${Math.min(Math.max(currentLap, 1), totalLaps)}/${totalLaps}`;

  // Same mode again: reset the times and the kart. The countdown starts
  // again on its own (the track is already loaded).
  const handleRetry = () => {
    restartRace();
    requestReset();
  };

  // Escape or P pauses and resumes
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code === "Escape" || event.code === "KeyP") {
        setPaused(!useGameManager.getState().paused);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setPaused]);

  useEffect(() => {
    applyVolume(volume);
  }, [volume, applyVolume]);

  useEffect(() => {
    if (gameOver) {
      const timer = setTimeout(() => {
        setShowGameOver(true);
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      setShowGameOver(false);
    }
  }, [gameOver]);

  useEffect(() => {
    if (gameStarted) {
      gsap.from(".game-ui", {
        y: -50,
        opacity: 0,
        duration: 0.5,
        ease: "power2.out"
      });
    }
  }, [gameStarted]);

  // Set up a timer to refresh the UI periodically
  useEffect(() => {
    if (gameStarted && !gameOver) {
      // Refresh UI every 100ms to ensure timers update
      intervalRef.current = setInterval(() => {
        setRefreshKey(prev => prev + 1);
      }, 100);
    }
    
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [gameStarted, gameOver]);

  if (!gameStarted && !gameOver) return null;

  return (
    <>
      {isTimeTrial && gameStarted && !gameOver && (
        <div className="game-ui time-trial">
          <div className="time-container">
            <div className="lap-info">
              <span>LAP</span>
              <span className="lap-counter">{lapLabel}</span>
            </div>
            <div className="time-item">
              <span>Lap Time:</span>
              <span className="time" key={`lap-${refreshKey}`}>{formatTime(currentLapTime)}</span>
            </div>
            <div className="time-item">
              <span>Best Lap:</span>
              <span className="time best" key={`best-${refreshKey}`}>{bestLapTime ? formatTime(bestLapTime) : "--:--:--"}</span>
            </div>
            <div className="time-item">
              <span>Total Time:</span>
              <span className="time" key={`total-${refreshKey}`}>{formatTime(totalTime)}</span>
            </div>
          </div>
          <div className="game-controls">
            <button className="game-btn" onClick={() => setPaused(true)} aria-label="Pause">II</button>
            <button className="game-btn" onClick={returnToHomepage}>Exit</button>
            <button className="game-btn reset" onClick={requestReset}>Reset</button>
          </div>
        </div>
      )}

      {!isTimeTrial && gameStarted && !gameOver && (
        <div className="game-ui regular-mode">
          <div className="game-info">
            <div className="position">
              <span className="position-label">Position</span>
              <span className="position-value">{ordinal(racePosition)}</span>
            </div>
            <div className="lap-info">
              <span>LAP</span>
              <span className="lap-counter">{lapLabel}</span>
            </div>
            <div className="total-time">
              <span>Time</span>
              <span className="time" key={`regular-total-${refreshKey}`}>{formatTime(totalTime)}</span>
            </div>
          </div>
          <div className="game-controls">
            <button className="game-btn" onClick={() => setPaused(true)} aria-label="Pause">II</button>
            <button className="game-btn" onClick={returnToHomepage}>Exit</button>
            <button className="game-btn reset" onClick={requestReset}>Reset</button>
          </div>
        </div>
      )}

      {gameStarted && !gameOver && currentLap === totalLaps && !raceNotice && (
        <div className="race-notice final-lap" key="final-lap">FINAL LAP</div>
      )}

      {gameStarted && !gameOver && raceNotice && (
        <div className="race-notice">
          {raceNotice === "wrongWay" ? "WRONG WAY" : "OFF COURSE – PRESS R"}
        </div>
      )}

      {paused && (
        <div className="game-over-modal pause-menu">
          <div className="game-over-content">
            <h2>Paused</h2>
            <div className="settings">
              <div className="setting">
                <span>Graphics</span>
                <div className="setting-options">
                  <button className={quality === "high" ? "active" : ""} onClick={() => setQuality("high")}>High</button>
                  <button className={quality === "low" ? "active" : ""} onClick={() => setQuality("low")}>Low (faster)</button>
                </div>
              </div>
              <label className="setting">
                <span>Volume</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                />
              </label>
            </div>
            <div className="game-over-buttons">
              <button className="retry-btn" onClick={() => setPaused(false)}>Resume</button>
              <button className="retry-btn" onClick={handleRetry}>Restart</button>
              <button className="home-btn" onClick={returnToHomepage}>Exit</button>
            </div>
          </div>
        </div>
      )}

      {showGameOver && (
        <div className="game-over-modal">
          <div className="game-over-content">
            <h2>Finished!</h2>
            <div className="time-trial-results">
              {!isTimeTrial && (
                <p className="total-time-result">
                  Position: <span>{ordinal(racePosition)}</span> of {racers}
                </p>
              )}
              <p className="total-time-result">
                Total Time: <span>{formatTime(totalTime)}</span>
                {newRecord.total && <strong className="new-record"> New record!</strong>}
              </p>
              {lapTimes.map((lapTime, index) => (
                <p className="lap-result" key={index}>
                  Lap {index + 1}: <span>{formatTime(lapTime)}</span>
                </p>
              ))}
              {bestLapTime && (
                <p className="best-lap-result">
                  Best Lap: <span>{formatTime(bestLapTime)}</span>
                  {newRecord.lap && <strong className="new-record"> New record!</strong>}
                </p>
              )}
              {modeRecords.total && (
                <p className="record-result">
                  Your records: <span>{formatTime(modeRecords.total)}</span> race,{" "}
                  <span>{formatTime(modeRecords.lap)}</span> lap
                </p>
              )}
            </div>
            <div className="game-over-buttons">
              <button className="retry-btn" onClick={handleRetry}>Retry</button>
              <button className="home-btn" onClick={returnToHomepage}>
                Return to Homepage
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default GameUI;
