
import { useEffect, useState } from "react";
import {
  Crosshair,
  Trophy,
  Swords,
  ChevronRight,
  Gamepad2,
  Target,
  Clock3,
} from "lucide-react";
import { supabase } from "./supabase";
import "./index.css";
import Admin from "./Admin";
// ==========================================
// TYPES
// ==========================================

type Team = {
  id: number;
  team_number: number;
  player1_name: string;
  player2_name: string;
  player1_photo: string;
  player2_photo: string;
};

type MatchSide = {
  label: string;
  teamId?: number;
};

type Match = {
  id: number;
  day: number;
  team1: MatchSide;
  team2: MatchSide;
  score1: number;
  score2: number;
  status: "completed" | "upcoming";
  stage: string;
  team1Kills: number;
  team2Kills: number;
  team1Rounds: number;
  team2Rounds: number;
};

type Standing = Team & {
  kills: number;
  roundPoints: number;
  total: number;
};

// ==========================================
// DAY INFORMATION
// ==========================================

const dayInfo = [
  {
    label: "DAY 01",
    subtitle: "LEAGUE STAGE",
    description: "Five teams. Ten matches. The battle begins.",
  },
  {
    label: "DAY 02",
    subtitle: "SURVIVAL STAGE",
    description: "Four qualified teams fight for the playoffs.",
  },
  {
    label: "DAY 03",
    subtitle: "PLAYOFFS & FINAL",
    description: "Three teams compete for the championship.",
  },
];

// ==========================================
// HELPERS
// ==========================================

const photoPath = (photo: string) => {
  if (!photo) return "";
  return photo.startsWith("/") ? photo : `/playerspic/${photo}`;
};

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  const [day, setDay] = useState(1);

  const [section, setSection] = useState<
    "leaderboard" | "results"
  >("leaderboard");

  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ==========================================
  // LOAD DATA FROM SUPABASE
  // ==========================================

  useEffect(() => {
    
    let active = true;

    const loadData = async () => {
      const [teamsResult, matchesResult] = await Promise.all([
        supabase
          .from("teams")
          .select("*")
          .order("team_number"),

        supabase
          .from("matches")
          .select("*")
          .order("match_number"),
      ]);

      if (!active) return;

      if (teamsResult.error) {
        setError(teamsResult.error.message);
        setLoading(false);
        return;
      }

      if (matchesResult.error) {
        setError(matchesResult.error.message);
        setLoading(false);
        return;
      }

      const loadedTeams = (teamsResult.data ?? []) as Team[];

      const loadedMatches: Match[] = (
        matchesResult.data ?? []
      ).map((item: any) => {
        const team1Kills = Number(item.team1_kills ?? 0);
        const team2Kills = Number(item.team2_kills ?? 0);
        const team1Rounds = Number(item.team1_rounds ?? 0);
        const team2Rounds = Number(item.team2_rounds ?? 0);

        return {
          id: Number(item.match_number),
          day: Number(item.day),

          team1: {
            label:
              item.team1_label ??
              `TEAM ${String(item.team1_id ?? "").padStart(2, "0")}`,
            teamId: item.team1_id
              ? Number(item.team1_id)
              : undefined,
          },

          team2: {
            label:
              item.team2_label ??
              `TEAM ${String(item.team2_id ?? "").padStart(2, "0")}`,
            teamId: item.team2_id
              ? Number(item.team2_id)
              : undefined,
          },

          score1: team1Kills + team1Rounds * 5,
          score2: team2Kills + team2Rounds * 5,

          status: item.status === "completed"
            ? "completed"
            : "upcoming",

          stage: item.stage ?? "TOURNAMENT MATCH",

          team1Kills,
          team2Kills,
          team1Rounds,
          team2Rounds,
        };
      });

      setTeams(loadedTeams);
      setMatches(loadedMatches);
      setError("");
      setLoading(false);
    };

    loadData();

    // Automatically refresh when database records change.
    const channel = supabase
      .channel("tournament-live-updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "matches",
        },
        () => loadData()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "teams",
        },
        () => loadData()
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);
  // ADMIN PAGE
if (window.location.pathname === "/admin") {
    return <Admin />;
  }

  // ==========================================
  // CALCULATE LEADERBOARD
  // ==========================================

  const standings: Standing[] = teams
    .map((item) => {
      let kills = 0;
      let roundPoints = 0;

      matches
        .filter(
          (match) =>
            match.day === day &&
            match.status === "completed"
        )
        .forEach((match) => {
          if (match.team1.teamId === item.id) {
            kills += match.team1Kills;
            roundPoints += match.team1Rounds * 5;
          }

          if (match.team2.teamId === item.id) {
            kills += match.team2Kills;
            roundPoints += match.team2Rounds * 5;
          }
        });

      return {
        ...item,
        kills,
        roundPoints,
        total: kills + roundPoints,
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.roundPoints - a.roundPoints ||
        b.kills - a.kills
    );

  const currentMatches = matches.filter(
    (match) => match.day === day
  );

  const getTeam = (id?: number) =>
    teams.find((item) => item.id === id);

  // ==========================================
  // PLAYER PHOTOS
  // ==========================================

  const renderPlayerPhotos = (selectedTeam: Team) => (
    <div className="player-avatars">
      <img
        src={photoPath(selectedTeam.player1_photo)}
        alt={selectedTeam.player1_name}
        className="player-avatar"
      />

      <img
        src={photoPath(selectedTeam.player2_photo)}
        alt={selectedTeam.player2_name}
        className="player-avatar second-avatar"
      />
    </div>
  );

  // ==========================================
  // MATCH TEAM
  // ==========================================

  const renderMatchTeam = (
    side: MatchSide,
    right = false
  ) => {
    const selectedTeam = getTeam(side.teamId);

    return (
      <div className={`match-team ${right ? "right-team" : ""}`}>
        {selectedTeam ? (
          <>
            <div className="match-player-photos">
              <img
                src={photoPath(selectedTeam.player1_photo)}
                alt={selectedTeam.player1_name}
                className="match-avatar"
              />

              <img
                src={photoPath(selectedTeam.player2_photo)}
                alt={selectedTeam.player2_name}
                className="match-avatar second-match-avatar"
              />
            </div>

            <strong>{selectedTeam.player1_name}</strong>

            <span>& {selectedTeam.player2_name}</span>
          </>
        ) : (
          <>
            <div className="match-avatar rank-avatar">
              <Trophy size={21} />
            </div>

            <strong>{side.label}</strong>
          </>
        )}
      </div>
    );
  };

  // ==========================================
  // LOADING AND ERROR
  // ==========================================

  if (loading) {
    return (
      <div className="app-shell">
        <div className="ambient ambient-one" />
        <div className="ambient ambient-two" />
        <div className="main-container">
          <div className="content-panel">
            <h2>CONNECTING TO TOURNAMENT DATABASE...</h2>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app-shell">
        <div className="main-container">
          <div className="content-panel">
            <h2>DATABASE CONNECTION ERROR</h2>
            <p>{error}</p>
            <button onClick={() => window.location.reload()}>
              TRY AGAIN
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      {/* HEADER */}

      <header className="topbar">
        <a href="/" className="brand">
          <div className="brand-icon">
            <Crosshair size={23} />
          </div>

          <div>
            <div className="brand-name">
              PUBG<span>MOBILE</span>
            </div>

            <div className="brand-caption">
              WOW TOURNAMENT
            </div>
          </div>
        </a>

        <div className="live-indicator">
          <span className="live-dot" />
          TOURNAMENT TRACKER
        </div>
      </header>

      <main className="main-container">

        {/* DAY SELECTOR */}

        <section className="day-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                TOURNAMENT OVERVIEW
              </div>

              <h2>
                CHOOSE YOUR <span>BATTLE DAY</span>
              </h2>
            </div>

            <div className="stage-label">
              <span className="live-dot" />
              THREE STAGES
            </div>
          </div>

          <div className="day-selector">
            {dayInfo.map((item, index) => {
              const dayNumber = index + 1;
              const active = day === dayNumber;

              return (
                <button
                  key={dayNumber}
                  className={`day-button ${
                    active ? "active" : ""
                  }`}
                  onClick={() => {
                    setDay(dayNumber);
                    setSection("leaderboard");
                  }}
                >
                  <span className="day-number">
                    0{dayNumber}
                  </span>

                  <span className="day-details">
                    <strong>{item.label}</strong>
                    <small>{item.subtitle}</small>
                  </span>

                  {active && (
                    <ChevronRight
                      className="day-arrow"
                      size={20}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="stage-description">
            <div>
              <span className="stage-tag">
                {dayInfo[day - 1].subtitle}
              </span>

              <h3>
                {dayInfo[day - 1].description}
              </h3>
            </div>

            <div className="stage-icon">
              <Gamepad2 size={28} />
            </div>
          </div>
        </section>

        {/* LEADERBOARD / RESULTS */}

        <section className="competition-section">
          <div className="content-tabs">
            <button
              className={
                section === "leaderboard"
                  ? "tab active"
                  : "tab"
              }
              onClick={() => setSection("leaderboard")}
            >
              <Trophy size={17} />
              LEADERBOARD
            </button>

            <button
              className={
                section === "results"
                  ? "tab active"
                  : "tab"
              }
              onClick={() => setSection("results")}
            >
              <Swords size={17} />
              MATCH RESULTS
            </button>
          </div>

          {/* LEADERBOARD */}

          {section === "leaderboard" ? (
            <div
              className="content-panel"
              key={`${day}-leaderboard`}
            >
              <div className="panel-header">
                <div>
                  <div className="eyebrow">
                    THE RANKINGS
                  </div>

                  <h2>
                    LEADER<span>BOARD</span>
                  </h2>

                  <p>
                    Every kill counts. Every victory matters.
                  </p>
                </div>

                <div className="panel-icon">
                  <Trophy size={26} />
                </div>
              </div>

              <div className="leaderboard">
                <div className="leaderboard-heading">
                  <span className="rank-heading">
                    RANK
                  </span>

                  <span className="team-heading">
                    TEAM / PLAYERS
                  </span>

                  <span className="kills-heading">
                    KILLS
                  </span>

                  <span className="points-heading">
                    TOTAL PTS
                  </span>
                </div>

                {standings.map((item, index) => (
                  <div
                    className={`leaderboard-row rank-${index + 1}`}
                    key={item.id}
                  >
                    <div className="rank-cell">
                      {index === 0 ? (
                        <Trophy size={19} />
                      ) : (
                        `0${index + 1}`
                      )}
                    </div>

                    <div className="team-cell">
                      {renderPlayerPhotos(item)}

                      <div className="player-names">
                        <strong>{item.player1_name}</strong>
                        <span>&</span>
                        <strong>{item.player2_name}</strong>
                      </div>
                    </div>

                    <div className="kills-cell">
                      <Target size={14} />
                      {item.kills}
                    </div>

                    <div className="points-cell">
                      <strong>{item.total}</strong>
                      <span>PTS</span>
                    </div>
                  </div>
                ))}

                {standings.length === 0 && (
                  <p>No teams found.</p>
                )}
              </div>

              <div className="scoring-note">
                <div>
                  <Target size={16} />
                  1 KILL = 1 POINT
                </div>

                <div>
                  <Trophy size={16} />
                  ROUND WIN = 5 POINTS
                </div>
              </div>
            </div>
          ) : (

            /* MATCH RESULTS */

            <div
              className="content-panel"
              key={`${day}-results`}
            >
              <div className="panel-header">
                <div>
                  <div className="eyebrow">
                    HEAD TO HEAD
                  </div>

                  <h2>
                    MATCH <span>CENTER</span>
                  </h2>
                </div>

                <div className="panel-icon">
                  <Swords size={26} />
                </div>
              </div>

              <div className="matches-list">
                {currentMatches.map((match) => {
                  const isFinal = match.stage === "GRAND FINAL";

                  return (
                    <div
                      className={`match-card ${
                        isFinal ? "grand-final-card" : ""
                      }`}
                      key={match.id}
                    >
                      <div className="match-meta">
                        <span>
                          MATCH {String(match.id).padStart(2, "0")}
                          {" · "}
                          {match.stage}
                        </span>

                        <span
                          className={`match-status ${match.status}`}
                        >
                          {match.status === "completed"
                            ? "COMPLETED"
                            : "UPCOMING"}
                        </span>
                      </div>

                      <div className="match-versus">
                        {renderMatchTeam(match.team1)}

                        <div className="match-score">
                          {match.status === "completed" ? (
                            <>
                              <strong>{match.score1}</strong>
                              <span>:</span>
                              <strong>{match.score2}</strong>
                            </>
                          ) : (
                            <span className="tbd">TBD</span>
                          )}
                        </div>

                        {renderMatchTeam(match.team2, true)}
                      </div>

                      {isFinal && (
                        <div className="final-label">
                          <Trophy size={14} />
                          THE GRAND FINAL
                        </div>
                      )}
                    </div>
                  );
                })}

                {currentMatches.length === 0 && (
                  <p>No matches scheduled for this day.</p>
                )}
              </div>

              <div className="match-footer-note">
                <Clock3 size={15} />
                PENDING MATCHES WILL BE UPDATED AFTER RESULTS
                ARE ANNOUNCED.
              </div>
            </div>
          )}
        </section>
      </main>

      {/* FOOTER */}

      <footer>
        <div className="footer-brand">
          PUBG<span>MOBILE</span>
        </div>

        <p>HUDAI KHELTE ASHCHI</p>

        <span>
          © 2026 WOW TOURNAMENT
        </span>
      </footer>
    </div>
  );
}

export default App;
