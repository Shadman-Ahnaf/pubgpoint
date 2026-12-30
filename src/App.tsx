
import { useEffect, useState } from "react";
import {
  Crosshair,
  Trophy,
  Swords,
  ChevronRight,
  Gamepad2,
  Target,
  Clock3,
  Medal,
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

  team1Player1Kills: number;
  team1Player2Kills: number;
  team2Player1Kills: number;
  team2Player2Kills: number;
};

type Standing = Team & {
  kills: number;
  roundPoints: number;
  total: number;
};

type MVPPlayer = {
  name: string;
  photo: string;
  teamName: string;
  teamNumber: number;
  kills: number;
  playerNumber: number;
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
    description: "Four qualified teams fight for three playoff spots.",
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

  return photo.startsWith("/")
    ? photo
    : `/playerspic/${photo}`;
};

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  const [day, setDay] = useState(1);

  const [section, setSection] = useState<
    "leaderboard" | "results" | "mvp"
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

        const team1Player1Kills = Number(
          item.team1_player1_kills ?? 0
        );

        const team1Player2Kills = Number(
          item.team1_player2_kills ?? 0
        );

        const team2Player1Kills = Number(
          item.team2_player1_kills ?? 0
        );

        const team2Player2Kills = Number(
          item.team2_player2_kills ?? 0
        );

        // Day 2 is Team Deathmatch.
        // Its score is the combined player kills.
        //
        // Day 1 and Day 3 retain the original scoring:
        // kills + round wins * 5.

        const score1 =
          Number(item.day) === 2
            ? team1Kills
            : team1Kills + team1Rounds * 5;

        const score2 =
          Number(item.day) === 2
            ? team2Kills
            : team2Kills + team2Rounds * 5;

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

          score1,
          score2,

          status:
            item.status === "completed"
              ? "completed"
              : "upcoming",

          stage: item.stage ?? "TOURNAMENT MATCH",

          team1Kills,
          team2Kills,
          team1Rounds,
          team2Rounds,

          team1Player1Kills,
          team1Player2Kills,
          team2Player1Kills,
          team2Player2Kills,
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

  // ==========================================
  // ADMIN PAGE
  // ==========================================

  if (window.location.pathname === "/admin") {
    return <Admin />;
  }

  // ==========================================
  // CALCULATE TEAM LEADERBOARD
  // ==========================================


const day2QualifiedTeamIds = new Set(
  matches
    .filter((match) => match.day === 2)
    .flatMap((match) => [
      match.team1.teamId,
      match.team2.teamId,
    ])
    .filter((id): id is number => id !== undefined)
);

const standings: Standing[] = teams
  .filter((team) =>
    day === 2
      ? day2QualifiedTeamIds.has(team.id)
      : true
  )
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

  // ==========================================
  // CURRENT DAY MATCHES
  // ==========================================

  const currentMatches = matches.filter(
    (match) => match.day === day
  );

  const getTeam = (id?: number) =>
    teams.find((item) => item.id === id);

  // ==========================================
  // DAY 2 MVP LEADERBOARD
  // ==========================================

  const mvpPlayers: MVPPlayer[] = [];

teams
  .filter((team) => day2QualifiedTeamIds.has(team.id))
  .forEach((team) => {
    let player1Kills = 0;
    let player2Kills = 0;

    matches
      .filter(
        (match) =>
          match.day === 2 &&
          match.status === "completed"
      )
      .forEach((match) => {
        if (match.team1.teamId === team.id) {
          player1Kills += match.team1Player1Kills;
          player2Kills += match.team1Player2Kills;
        }

        if (match.team2.teamId === team.id) {
          player1Kills += match.team2Player1Kills;
          player2Kills += match.team2Player2Kills;
        }
      });

    mvpPlayers.push({
      name: team.player1_name,
      photo: team.player1_photo,
      teamName: `TEAM ${String(team.team_number).padStart(2, "0")}`,
      teamNumber: team.team_number,
      kills: player1Kills,
      playerNumber: 1,
    });

    mvpPlayers.push({
      name: team.player2_name,
      photo: team.player2_photo,
      teamName: `TEAM ${String(team.team_number).padStart(2, "0")}`,
      teamNumber: team.team_number,
      kills: player2Kills,
      playerNumber: 2,
    });
  });

  // Highest kills first.
  // Team number and player number are used as tie-breakers.

  mvpPlayers.sort(
    (a, b) =>
      b.kills - a.kills ||
      a.teamNumber - b.teamNumber ||
      a.playerNumber - b.playerNumber
  );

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

        {/* LEADERBOARD / RESULTS / MVP */}

        <section className="competition-section">

          {/* CONTENT TABS */}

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

            <button
              className={
                section === "mvp"
                  ? "tab active"
                  : "tab"
              }
              onClick={() => setSection("mvp")}
            >
              <Medal size={17} />
              MVP
            </button>
          </div>

          {/* ======================================
              TEAM LEADERBOARD
          ====================================== */}

          {section === "leaderboard" && (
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
                {day === 2 ? (
                  <>
                    <div>
                      <Target size={16} />
                      TEAM POINTS = COMBINED PLAYER KILLS
                    </div>

                    <div>
                      <Trophy size={16} />
                      FIRST TEAM TO 40 WINS
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <Target size={16} />
                      1 KILL = 1 POINT
                    </div>

                    <div>
                      <Trophy size={16} />
                      ROUND WIN = 5 POINTS
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ======================================
              MATCH RESULTS
          ====================================== */}

          {section === "results" && (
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
                  const isFinal =
                    match.stage === "GRAND FINAL";

                  return (
                    <div
                      className={`match-card ${
                        isFinal ? "grand-final-card" : ""
                      }`}
                      key={match.id}
                    >
                      <div className="match-meta">
                        <span>
                          MATCH{" "}
                          {String(match.id).padStart(2, "0")}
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

          {/* ======================================
              MVP LEADERBOARD
          ====================================== */}

          {section === "mvp" && (
            <div
              className="content-panel"
              key="day-2-mvp"
            >
              <div className="panel-header">
                <div>
                  <div className="eyebrow">
                    DAY 02 · INDIVIDUAL PERFORMANCE
                  </div>

                  <h2>
                    MVP <span>LEADERBOARD</span>
                  </h2>

                  <p>
                    The players with the most eliminations.
                  </p>
                </div>

                <div className="panel-icon">
                  <Medal size={26} />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  marginTop: "24px",
                }}
              >
                {mvpPlayers.map((player, index) => (
                  <div
                    key={`${player.teamNumber}-${player.playerNumber}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                      padding: "14px 16px",
                      borderRadius: "12px",
                      background:
                        index === 0
                          ? "rgba(255, 193, 7, 0.10)"
                          : "rgba(255, 255, 255, 0.035)",
                      border:
                        index === 0
                          ? "1px solid rgba(255, 193, 7, 0.35)"
                          : "1px solid rgba(255, 255, 255, 0.07)",
                    }}
                  >
                    {/* RANK */}

                    <div
                      style={{
                        width: "30px",
                        minWidth: "30px",
                        textAlign: "center",
                        fontWeight: 800,
                        fontSize: "15px",
                      }}
                    >
                      {index === 0 ? (
                        <Trophy
                          size={21}
                          color="#f5c542"
                        />
                      ) : (
                        String(index + 1).padStart(2, "0")
                      )}
                    </div>

                    {/* PLAYER PHOTO */}

                    <img
                      src={photoPath(player.photo)}
                      alt={player.name}
                      style={{
                        width: "54px",
                        height: "54px",
                        minWidth: "54px",
                        borderRadius: "50%",
                        objectFit: "cover",
                        border:
                          index === 0
                            ? "2px solid #f5c542"
                            : "2px solid rgba(255,255,255,0.15)",
                      }}
                    />

                    {/* PLAYER INFORMATION */}

                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          fontSize: "15px",
                          fontWeight: 800,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {player.name}
                      </strong>

                      <span
                        style={{
                          display: "block",
                          marginTop: "4px",
                          fontSize: "11px",
                          opacity: 0.65,
                          letterSpacing: "0.5px",
                        }}
                      >
                        {player.teamName}
                      </span>
                    </div>

                    {/* KILLS */}

                    <div
                      style={{
                        textAlign: "right",
                        minWidth: "55px",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          fontSize: "23px",
                          fontWeight: 900,
                          color:
                            index === 0
                              ? "#f5c542"
                              : "inherit",
                        }}
                      >
                        {player.kills}
                      </strong>

                      <span
                        style={{
                          fontSize: "10px",
                          letterSpacing: "1px",
                          opacity: 0.65,
                        }}
                      >
                        KILLS
                      </span>
                    </div>
                  </div>
                ))}

                {mvpPlayers.length === 0 && (
                  <p>No players found.</p>
                )}
              </div>

              <div className="scoring-note">
                <div>
                  <Target size={16} />
                  INDIVIDUAL KILLS
                </div>

                <div>
                  <Medal size={16} />
                  DAY 02 MVP RANKINGS
                </div>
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
