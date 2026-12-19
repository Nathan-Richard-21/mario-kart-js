import { FINISH_PROGRESS, trackPath } from "./trackPath";

// The player's race in numbers, for the results screen. PlayerController
// fills it in as the race goes: it changes every frame, so it is a plain
// object kept in the game manager rather than store state.
export function createRaceStats() {
  return {
    topSpeed: 0, // units/s
    distance: 0, // units driven forwards
    driveTime: 0, // seconds of racing
    offRoadTime: 0, // seconds on sand or grass
    boostPads: 0,
    miniTurbos: 0, // drift boosts
    slipstreams: 0,
    start: null, // "great" (start boost) | "early" | null
    wallHits: 0,
    kartHits: 0,
    startPlace: null, // the player's place when the race started
    placesGained: 0, // places taken from other karts, all race long
    lapPlaces: [], // the player's place as each lap ended
  };
}

// Speeds on screen: a unit is about a metre (the kart is ~2.6 units long)
export const toKmh = (speed) => Math.round(speed * 3.6);

// Time Trial medals, by the average lap time (ms). A steady drive along the
// middle of the road, drifting through the corners, laps in ~50 s.
export const MEDALS = [
  { name: "Gold", lap: 48000 },
  { name: "Silver", lap: 51000 },
  { name: "Bronze", lap: 56000 },
];

export const getMedal = (totalTime, laps) => MEDALS.find((medal) => totalTime / laps <= medal.lap) || null;

// The finishing order when the player crosses the line: karts that have
// already finished, with their times, then the player, then the karts still
// racing, with the time they are on course for (`estimated`).
export function getStandings(opponents, raceTime, totalLaps) {
  const finish = totalLaps * trackPath.length + FINISH_PROGRESS;
  const racers = opponents.map((kart) => ({
    name: kart.name,
    index: kart.index,
    time: kart.finished ? kart.finishTime : raceTime * (finish / Math.max(kart.progress, 1)),
    estimated: !kart.finished,
  }));
  racers.push({ name: "You", player: true, time: raceTime, estimated: false });
  return racers.sort((a, b) => a.time - b.time);
}
