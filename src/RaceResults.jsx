import { useGameManager } from "./gameManager";
import { useSettings } from "./settings";
import { RACER_COLORS, getKart } from "./race/karts";
import { MEDALS, getMedal, toKmh } from "./race/stats";

const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

// The end of a race: the finishing order (races), the medal (Time Trial),
// the times and records, and the player's race in numbers (race/stats.js).
export function RaceResults({ onRetry, onHome }) {
  const isTimeTrial = useGameManager((state) => state.isTimeTrial);
  const totalTime = useGameManager((state) => state.totalTime);
  const totalLaps = useGameManager((state) => state.totalLaps);
  const lapTimes = useGameManager((state) => state.lapTimes);
  const bestLapTime = useGameManager((state) => state.bestLapTime);
  const racePosition = useGameManager((state) => state.racePosition);
  const records = useGameManager((state) => state.records);
  const newRecord = useGameManager((state) => state.newRecord);
  const standings = useGameManager((state) => state.standings);
  const stats = useGameManager((state) => state.raceStats);
  const formatTime = useGameManager((state) => state.formatTime);
  const kart = getKart(useSettings((state) => state.kart));

  const modeRecords = records[isTimeTrial ? "trial" : "regular"] || {};
  const medal = isTimeTrial ? getMedal(totalTime, totalLaps) : null;
  const bestLap = lapTimes.indexOf(bestLapTime);
  const averageSpeed = stats.driveTime > 0 ? stats.distance / stats.driveTime : 0;
  const start = stats.start === "great" ? " · great start" : stats.start === "early" ? " · early start" : "";

  return (
    <div className="game-over-modal">
      <div className="game-over-content results">
        <h2>Finished!</h2>
        <p className={`results-headline ${medal ? medal.name.toLowerCase() : ""}`}>
          {isTimeTrial
            ? medal
              ? `${medal.name} medal`
              : "No medal this time"
            : `${ordinal(racePosition)} of ${standings.length || 1}`}
        </p>

        <div className={`results-columns ${isTimeTrial ? "single" : ""}`}>
          {!isTimeTrial && (
            <div className="standings">
              <h3>Standings</h3>
              <ol>
                {standings.map((racer, place) => (
                  <li key={racer.player ? "you" : racer.index} className={racer.player ? "you" : ""}>
                    <span className="place">{place + 1}</span>
                    <span
                      className="swatch"
                      style={{ background: racer.player ? kart.swatch : RACER_COLORS[racer.index % RACER_COLORS.length] }}
                    />
                    <span className="name">{racer.name}</span>
                    <span className="time" title={racer.estimated ? "Still racing: expected time" : undefined}>
                      {racer.estimated ? "~" : ""}
                      {formatTime(racer.time)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="your-race">
            <h3>Your race · {kart.name}</h3>
            <dl>
              <dt>Total time</dt>
              <dd>
                {formatTime(totalTime)}
                {newRecord.total && <strong className="new-record"> New record!</strong>}
              </dd>
              {bestLapTime && (
                <>
                  <dt>Best lap</dt>
                  <dd>
                    {formatTime(bestLapTime)} (lap {bestLap + 1})
                    {newRecord.lap && <strong className="new-record"> New record!</strong>}
                  </dd>
                </>
              )}
              <dt>Laps</dt>
              <dd className="lap-list">
                {lapTimes.map((lapTime, index) => (
                  <span key={index} className={index === bestLap ? "best" : ""}>
                    {formatTime(lapTime)}
                    {!isTimeTrial && stats.lapPlaces[index] ? ` (${ordinal(stats.lapPlaces[index])})` : ""}
                  </span>
                ))}
              </dd>
              <dt>Top speed</dt>
              <dd>{toKmh(stats.topSpeed)} km/h</dd>
              <dt>Average speed</dt>
              <dd>{toKmh(averageSpeed)} km/h</dd>
              <dt>Boosts</dt>
              <dd>
                {stats.boostPads} pads · {stats.miniTurbos} drift · {stats.slipstreams} slipstream{start}
              </dd>
              {!isTimeTrial && (
                <>
                  <dt>Overtakes</dt>
                  <dd>
                    {stats.placesGained}
                    {stats.startPlace ? ` (started ${ordinal(stats.startPlace)})` : ""}
                  </dd>
                </>
              )}
              <dt>Crashes</dt>
              <dd>
                {stats.wallHits} walls · {stats.kartHits} karts
              </dd>
              <dt>Off the road</dt>
              <dd>{stats.offRoadTime.toFixed(1)} s</dd>
            </dl>
            {isTimeTrial && (
              <p className="medal-targets">
                Average lap for a medal:{" "}
                {MEDALS.map((target) => `${target.name} ${formatTime(target.lap)}`).join(" · ")}
              </p>
            )}
            {modeRecords.total && (
              <p className="record-result">
                Your records: <span>{formatTime(modeRecords.total)}</span> race,{" "}
                <span>{formatTime(modeRecords.lap)}</span> lap
              </p>
            )}
          </div>
        </div>

        <div className="game-over-buttons">
          <button className="retry-btn" onClick={onRetry}>Retry</button>
          <button className="home-btn" onClick={onHome}>
            Return to Homepage
          </button>
        </div>
      </div>
    </div>
  );
}
