
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import {
  LockKeyhole,
  Save,
  LogOut,
  ArrowLeft,
  Trophy,
  Medal,
  CheckCircle2,
} from "lucide-react";

const ADMIN_UID = "05befcb7-a221-40ff-a900-7a0bb0c5d4d5";

type Team = {
  id: number;
  team_number: number;
  player1_name: string;
  player2_name: string;
};

type Match = {
  id: number;
  match_number: number;
  day: number;
  stage: string;
  team1_id: number | null;
  team2_id: number | null;
  team1_label: string | null;
  team2_label: string | null;
  team1_kills: number;
  team2_kills: number;
  team1_rounds: number;
  team2_rounds: number;
  status: string;
};

type Standing = {
  team: Team;
  kills: number;
  rounds: number;
  roundPoints: number;
  total: number;
};

export default function Admin() {
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [qualifying, setQualifying] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? "");
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUserId(session?.user.id ?? "");
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  const loadData = async () => {
    const [teamResult, matchResult] = await Promise.all([
      supabase.from("teams").select("*").order("team_number"),
      supabase.from("matches").select("*").order("match_number"),
    ]);

    if (teamResult.error) throw teamResult.error;
    if (matchResult.error) throw matchResult.error;

    setTeams(teamResult.data ?? []);
    setMatches(matchResult.data ?? []);
  };

  useEffect(() => {
    if (userId !== ADMIN_UID) return;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        await loadData();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load tournament data."
        );
      }

      setLoading(false);
    };

    load();
  }, [userId]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
      return;
    }

    if (data.user.id !== ADMIN_UID) {
      await supabase.auth.signOut();
      setError("This account is not authorized as tournament admin.");
      return;
    }

    setUserId(data.user.id);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUserId("");
    setMatches([]);
    setTeams([]);
  };

  const updateMatch = (
    matchId: number,
    field: keyof Match,
    value: number
  ) => {
    setMatches((previous) =>
      previous.map((match) =>
        match.id === matchId
          ? { ...match, [field]: value }
          : match
      )
    );
  };

  const saveResult = async (match: Match) => {
    setSaving(match.id);
    setError("");
    setSuccess("");

    const { error } = await supabase
      .from("matches")
      .update({
        team1_kills: match.team1_kills,
        team2_kills: match.team2_kills,
        team1_rounds: match.team1_rounds,
        team2_rounds: match.team2_rounds,
        status: "completed",
      })
      .eq("id", match.id);

    if (error) {
      setError(error.message);
    } else {
      setMatches((previous) =>
        previous.map((item) =>
          item.id === match.id
            ? { ...item, status: "completed" }
            : item
        )
      );

      setSuccess(`Match ${match.match_number} saved successfully.`);
    }

    setSaving(null);
  };

  const getTeamName = (id: number | null, label: string | null) => {
    if (!id) return label || "TBD";

    const team = teams.find((item) => item.id === id);

    return team
      ? `Team ${String(team.team_number).padStart(2, "0")} — ${team.player1_name} & ${team.player2_name}`
      : label || "TBD";
  };

  // ==========================================
  // CALCULATE DAY 1 FINAL STANDINGS
  // ==========================================

  const day1Matches = matches.filter((match) => match.day === 1);

  const day1Complete =
    day1Matches.length === 10 &&
    day1Matches.every((match) => match.status === "completed");

  const standings: Standing[] = teams
    .map((team) => {
      let kills = 0;
      let rounds = 0;

      day1Matches.forEach((match) => {
        if (match.status !== "completed") return;

        if (match.team1_id === team.id) {
          kills += match.team1_kills;
          rounds += match.team1_rounds;
        }

        if (match.team2_id === team.id) {
          kills += match.team2_kills;
          rounds += match.team2_rounds;
        }
      });

      return {
        team,
        kills,
        rounds,
        roundPoints: rounds * 5,
        total: kills + rounds * 5,
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.roundPoints - a.roundPoints ||
        b.kills - a.kills ||
        a.team.team_number - b.team.team_number
    );

  const day2Matches = matches.filter((match) => match.day === 2);

  const alreadyQualified =
    day2Matches.length === 6 &&
    day2Matches.every(
      (match) => match.team1_id !== null && match.team2_id !== null
    );

  const day2HasResults = day2Matches.some(
    (match) => match.status === "completed"
  );

  // ==========================================
  // QUALIFY TOP 4 INTO DAY 2
  // ==========================================

  const qualifyTopFour = async () => {
    setError("");
    setSuccess("");

    if (!day1Complete) {
      setError("All 10 Day 1 matches must be completed first.");
      return;
    }

    if (standings.length < 4) {
      setError("Could not find four teams to qualify.");
      return;
    }

    if (day2Matches.length !== 6) {
      setError("Expected six Day 2 fixtures (Matches 11–16).");
      return;
    }

    if (day2HasResults) {
      setError(
        "Day 2 already has completed results. Qualification cannot be changed."
      );
      return;
    }

    const top4 = standings.slice(0, 4);

    const confirmed = window.confirm(
      "QUALIFY TOP 4 TEAMS?\n\n" +
      top4
        .map(
          (standing, index) =>
            `${index + 1}. TEAM ${String(
              standing.team.team_number
            ).padStart(2, "0")} - ${standing.total} points`
        )
        .join("\n") +
      "\n\nThese teams will be assigned to all six Day 2 fixtures."
    );

    if (!confirmed) return;

    const rank1 = top4[0].team;
    const rank2 = top4[1].team;
    const rank3 = top4[2].team;
    const rank4 = top4[3].team;

    const fixtures = [
      { number: 11, team1: rank1, team2: rank4 },
      { number: 12, team1: rank2, team2: rank3 },
      { number: 13, team1: rank1, team2: rank3 },
      { number: 14, team1: rank2, team2: rank4 },
      { number: 15, team1: rank1, team2: rank2 },
      { number: 16, team1: rank3, team2: rank4 },
    ];

    setQualifying(true);

    try {
      // Update the six existing Day 2 fixtures.
      for (const fixture of fixtures) {
        const { error } = await supabase
          .from("matches")
          .update({
            team1_id: fixture.team1.id,
            team2_id: fixture.team2.id,
            team1_label: `TEAM ${String(
              fixture.team1.team_number
            ).padStart(2, "0")}`,
            team2_label: `TEAM ${String(
              fixture.team2.team_number
            ).padStart(2, "0")}`,
          })
          .eq("match_number", fixture.number)
          .eq("day", 2);

        if (error) throw error;
      }

      await loadData();

      setSuccess(
        "Top 4 qualified successfully! All six Day 2 fixtures have been updated."
      );
    } catch (err) {
      setError(
        `Qualification could not fully complete: ${
          err instanceof Error ? err.message : "Unknown error"
        }. Please reload the page and check Day 2 fixtures before retrying.`
      );

      try {
        await loadData();
      } catch {
        // Keep the original error visible.
      }
    }

    setQualifying(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07111c] text-white flex items-center justify-center">
        Loading tournament admin...
      </div>
    );
  }

  if (userId !== ADMIN_UID) {
    return (
      <div className="min-h-screen bg-[#07111c] text-white flex items-center justify-center p-5">
        <form
          onSubmit={login}
          className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#101e2d] p-8"
        >
          <div className="mb-6 flex items-center gap-3">
            <LockKeyhole size={28} className="text-cyan-400" />
            <div>
              <h1 className="text-2xl font-bold">ADMIN LOGIN</h1>
              <p className="text-sm text-slate-400">
                WOW Tournament Control
              </p>
            </div>
          </div>

          <label className="mb-2 block text-sm text-slate-300">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mb-4 w-full rounded-lg border border-slate-600 bg-[#07111c] p-3 text-white outline-none focus:border-cyan-400"
            placeholder="Admin email"
          />

          <label className="mb-2 block text-sm text-slate-300">
            Password
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mb-5 w-full rounded-lg border border-slate-600 bg-[#07111c] p-3 text-white outline-none focus:border-cyan-400"
            placeholder="Password"
          />

          {error && (
            <p className="mb-4 text-sm text-red-400">{error}</p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-cyan-500 p-3 font-bold text-slate-950 hover:bg-cyan-400"
          >
            LOGIN
          </button>

          <a
            href="/"
            className="mt-5 block text-center text-sm text-slate-400 hover:text-white"
          >
            <ArrowLeft size={15} className="mr-1 inline" />
            Back to tournament
          </a>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07111c] px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold tracking-widest text-cyan-400">
              WOW TOURNAMENT
            </p>
            <h1 className="mt-1 text-3xl font-black">ADMIN PANEL</h1>
            <p className="mt-1 text-sm text-slate-400">
              Enter results and manage tournament qualification.
            </p>
          </div>

          <div className="flex gap-3">
            <a
              href="/"
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
            >
              VIEW WEBSITE
            </a>
            <button
              onClick={logout}
              className="flex items-center gap-2 rounded-lg bg-red-500/15 px-4 py-2 text-sm text-red-400 hover:bg-red-500/25"
            >
              <LogOut size={16} /> Logout
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-green-300">
            {success}
          </div>
        )}

        {/* DAY 1 QUALIFICATION */}
        <section className="mb-10 rounded-2xl border border-cyan-500/30 bg-[#101e2d] p-5 md:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-cyan-400">
                <Trophy size={20} />
                <span className="text-xs font-bold tracking-widest">
                  TOURNAMENT QUALIFICATION
                </span>
              </div>
              <h2 className="mt-2 text-2xl font-black">
                DAY 1 — FINAL STANDINGS
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Top four teams advance to Day 2.
              </p>
            </div>

            <span
              className={`rounded-full px-3 py-2 text-xs font-bold ${
                day1Complete
                  ? "bg-green-500/15 text-green-400"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              {day1Complete
                ? "DAY 1 COMPLETED"
                : `${day1Matches.filter(
                    (m) => m.status === "completed"
                  ).length} / 10 MATCHES COMPLETED`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left">
              <thead>
                <tr className="border-b border-slate-700 text-xs text-slate-400">
                  <th className="px-3 py-3">RANK</th>
                  <th className="px-3 py-3">TEAM</th>
                  <th className="px-3 py-3 text-center">KILLS</th>
                  <th className="px-3 py-3 text-center">ROUND PTS</th>
                  <th className="px-3 py-3 text-right">TOTAL</th>
                  <th className="px-3 py-3 text-right">STATUS</th>
                </tr>
              </thead>

              <tbody>
                {standings.map((standing, index) => (
                  <tr
                    key={standing.team.id}
                    className={`border-b border-slate-800 ${
                      index < 4 ? "bg-cyan-500/5" : ""
                    }`}
                  >
                    <td className="px-3 py-4 font-black">
                      {index === 0 ? (
                        <Trophy size={19} className="text-yellow-400" />
                      ) : index === 1 ? (
                        <Medal size={19} className="text-slate-300" />
                      ) : index === 2 ? (
                        <Medal size={19} className="text-amber-600" />
                      ) : (
                        `#${index + 1}`
                      )}
                    </td>

                    <td className="px-3 py-4">
                      <p className="font-bold">
                        TEAM {String(
                          standing.team.team_number
                        ).padStart(2, "0")}
                      </p>
                      <p className="text-xs text-slate-400">
                        {standing.team.player1_name} &{" "}
                        {standing.team.player2_name}
                      </p>
                    </td>

                    <td className="px-3 py-4 text-center tabular-nums">
                      {standing.kills}
                    </td>

                    <td className="px-3 py-4 text-center tabular-nums">
                      {standing.roundPoints}
                    </td>

                    <td className="px-3 py-4 text-right font-black tabular-nums text-cyan-300">
                      {standing.total}
                    </td>

                    <td className="px-3 py-4 text-right">
                      {index < 4 ? (
                        <span className="text-xs font-bold text-green-400">
                          QUALIFIED
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-slate-500">
                          OUT
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              <p>Scoring: 1 kill = 1 point</p>
              <p>1 round win = 5 points</p>
            </div>

            <button
              onClick={qualifyTopFour}
              disabled={
                !day1Complete ||
                qualifying ||
                day2HasResults ||
                standings.length < 4 ||
                day2Matches.length !== 6
              }
              className="flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 font-black text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {qualifying ? (
                "QUALIFYING..."
              ) : alreadyQualified ? (
                <>
                  <CheckCircle2 size={18} />
                  TOP 4 QUALIFIED
                </>
              ) : (
                <>
                  <Trophy size={18} />
                  QUALIFY TOP 4
                </>
              )}
            </button>
          </div>

          {alreadyQualified && (
            <p className="mt-3 text-right text-xs text-green-400">
              Day 2 fixtures have been assigned to the qualified teams.
            </p>
          )}

          {day2HasResults && (
            <p className="mt-3 text-right text-xs text-amber-400">
              Day 2 results have started. Qualification is locked.
            </p>
          )}
        </section>

        {/* MATCH RESULT MANAGEMENT */}
        {[1, 2, 3].map((day) => (
          <section key={day} className="mb-10">
            <h2 className="mb-4 border-b border-slate-700 pb-3 text-xl font-bold">
              DAY 0{day}
              <span className="ml-3 text-sm font-normal text-slate-400">
                {day === 1
                  ? "LEAGUE STAGE"
                  : day === 2
                  ? "SURVIVAL STAGE"
                  : "PLAYOFFS & FINAL"}
              </span>
            </h2>

            <div className="space-y-4">
              {matches
                .filter((match) => match.day === day)
                .map((match) => (
                  <div
                    key={match.id}
                    className="rounded-xl border border-slate-700 bg-[#101e2d] p-5"
                  >
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold">
                          MATCH {String(
                            match.match_number
                          ).padStart(2, "0")}
                        </p>
                        <p className="text-xs text-slate-400">
                          {match.stage}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          match.status === "completed"
                            ? "bg-green-500/15 text-green-400"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {match.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2">
                      {[
                        {
                          label: getTeamName(
                            match.team1_id,
                            match.team1_label
                          ),
                          kills: "team1_kills" as const,
                          rounds: "team1_rounds" as const,
                        },
                        {
                          label: getTeamName(
                            match.team2_id,
                            match.team2_label
                          ),
                          kills: "team2_kills" as const,
                          rounds: "team2_rounds" as const,
                        },
                      ].map((side, index) => (
                        <div
                          key={index}
                          className="rounded-lg bg-[#07111c] p-4"
                        >
                          <p className="mb-4 min-h-10 text-sm font-semibold text-cyan-300">
                            {side.label}
                          </p>

                          <div className="grid grid-cols-2 gap-3">
                            <label className="text-xs text-slate-400">
                              KILLS
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={match[side.kills]}
                                onChange={(e) =>
                                  updateMatch(
                                    match.id,
                                    side.kills,
                                    Math.max(
                                      0,
                                      Number(e.target.value)
                                    )
                                  )
                                }
                                className="mt-2 w-full rounded-lg border border-slate-600 bg-[#101e2d] p-3 text-lg font-bold text-white"
                              />
                            </label>

                            <label className="text-xs text-slate-400">
                              ROUNDS WON
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={match[side.rounds]}
                                onChange={(e) =>
                                  updateMatch(
                                    match.id,
                                    side.rounds,
                                    Math.max(
                                      0,
                                      Number(e.target.value)
                                    )
                                  )
                                }
                                className="mt-2 w-full rounded-lg border border-slate-600 bg-[#101e2d] p-3 text-lg font-bold text-white"
                              />
                            </label>
                          </div>

                          <p className="mt-3 text-xs text-slate-400">
                            Points:{" "}
                            {match[side.kills] +
                              match[side.rounds] * 5}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-400">
                        Total points:{" "}
                        <strong className="text-white">
                          {match.team1_kills +
                            match.team1_rounds * 5}
                          {" : "}
                          {match.team2_kills +
                            match.team2_rounds * 5}
                        </strong>
                      </p>

                      <button
                        onClick={() => saveResult(match)}
                        disabled={saving === match.id}
                        className="flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                      >
                        <Save size={16} />
                        {saving === match.id
                          ? "SAVING..."
                          : "SAVE RESULT"}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
