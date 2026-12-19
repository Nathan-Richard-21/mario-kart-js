import { lazy, Suspense } from "react";
import { KARTS, STAT_NAMES, getKart } from "./race/karts";
import { RACE_OPTIONS, useSettings } from "./settings";
import "./RaceSetup.css";

// The 3D preview loads three.js, so it comes in its own chunk
const KartPreview = lazy(() => import("./KartPreview"));

const OPTION_LABELS = {
  difficulty: { easy: "Easy", normal: "Normal", hard: "Hard" },
};

// A row of buttons for one race option (difficulty, laps, opponents)
function OptionRow({ name, label, value, onChange }) {
  return (
    <div className="race-option">
      <span>{label}</span>
      <div className="race-option-buttons">
        {RACE_OPTIONS[name].map((option) => (
          <button
            key={option}
            className={option === value ? "active" : ""}
            onClick={() => onChange(option)}
          >
            {OPTION_LABELS[name]?.[option] ?? option}
          </button>
        ))}
      </div>
    </div>
  );
}

// Choices made before a race: the kart (with its stats and a 3D view), the
// computer drivers' difficulty, the laps and the number of opponents. They are
// kept in the browser for the next visit.
export default function RaceSetup() {
  const kart = getKart(useSettings((state) => state.kart));
  const difficulty = useSettings((state) => state.difficulty);
  const laps = useSettings((state) => state.laps);
  const opponents = useSettings((state) => state.opponents);
  const setRaceSetup = useSettings((state) => state.setRaceSetup);

  return (
    <div className="race-setup">
      <h3>Choose your kart</h3>
      <div className="kart-select">
        <div className="kart-preview" style={{ "--kart-color": kart.swatch }}>
          <Suspense fallback={null}>
            <KartPreview kart={kart} />
          </Suspense>
        </div>
        <div className="kart-details">
          <div className="kart-choices" role="radiogroup" aria-label="Kart">
            {KARTS.map((option) => (
              <button
                key={option.id}
                role="radio"
                aria-checked={option.id === kart.id}
                className={`kart-choice ${option.id === kart.id ? "active" : ""}`}
                onClick={() => setRaceSetup({ kart: option.id })}
              >
                <span className="kart-swatch" style={{ background: option.swatch }} />
                {option.name}
              </button>
            ))}
          </div>
          <p className="kart-description">{kart.description}</p>
          <div className="kart-stats">
            {Object.entries(STAT_NAMES).map(([key, label]) => (
              <div className="kart-stat" key={key}>
                <span>{label}</span>
                <div className="stat-bar" aria-label={`${label} ${kart.stats[key]} of 5`}>
                  {[1, 2, 3, 4, 5].map((point) => (
                    <i key={point} className={point <= kart.stats[key] ? "on" : ""} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="race-options">
        <OptionRow name="difficulty" label="Difficulty" value={difficulty} onChange={(value) => setRaceSetup({ difficulty: value })} />
        <OptionRow name="laps" label="Laps" value={laps} onChange={(value) => setRaceSetup({ laps: value })} />
        <OptionRow name="opponents" label="Opponents" value={opponents} onChange={(value) => setRaceSetup({ opponents: value })} />
      </div>
      <p className="race-setup-note">Difficulty and opponents apply to races; Time Trial is you against the clock.</p>
    </div>
  );
}
