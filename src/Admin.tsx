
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
  Target,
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
  team1_player1_kills: number;
  team1_player2_kills: number;
  team2_player1_kills: number;
  team2_player2_kills: number;
  status: string;
};

type Standing = {
  team: Team;
  kills: number;
  rounds: number;
  roundPoints: number;
  total: number;
};

type Day2Standing = {
  team: Team;
  points: number;
  matchesPlayed: number;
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
      (_event, session) => setUserId(session?.user.id ?? "")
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
    setMatches(
      (matchResult.data ?? []).map((match: any) => ({
        ...match,
        team1_player1_kills: Number(match.team1_player1_kills ?? 0),
        team1_player2_kills: Number(match.team1_player2_kills ?? 0),
        team2_player1_kills: Number(match.team2_player1_kills ?? 0),
        team2_player2_kills: Number(match.team2_player2_kills ?? 0),
      }))
    );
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
          err instanceof Error ? err.message : "Could not load tournament data."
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
        match.id === matchId ? { ...match, [field]: value } : match
      )
    );
  };

  const saveResult = async (match: Match) => {
    setError("");
    setSuccess("");

    let updateData: Record<string, number | string>;

    if (match.day === 2) {
      const team1Total =
        match.team1_player1_kills + match.team1_player2_kills;
      const team2Total =
        match.team2_player1_kills + match.team2_player2_kills;

      if (
        !Number.isInteger(match.team1_player1_kills) ||
        !Number.isInteger(match.team1_player2_kills) ||
        !Number.isInteger(match.team2_player1_kills) ||
        !Number.isInteger(match.team2_player2_kills) ||
        Math.min(
          match.team1_player1_kills,
          match.team1_player2_kills,
          match.team2_player1_kills,
          match.team2_player2_kills
        ) < 0
      ) {
        setError("Player kills must be non-negative whole numbers.");
        return;
      }

      if (team1Total > 40 || team2Total > 40) {
        setError("A team's Deathmatch points cannot exceed 40.");
        return;
      }

      if ((team1Total === 40) === (team2Total === 40)) {
        setError("The winning team must reach exactly 40 points.");
        return;
      }

      updateData = {
        team1_player1_kills: match.team1_player1_kills,
        team1_player2_kills: match.team1_player2_kills,
        team2_player1_kills: match.team2_player1_kills,
        team2_player2_kills: match.team2_player2_kills,
        team1_kills: team1Total,
        team2_kills: team2Total,
        status: "completed",
      };
    } else {
      updateData = {
        team1_kills: match.team1_kills,
        team2_kills: match.team2_kills,
        team1_rounds: match.team1_rounds,
        team2_rounds: match.team2_rounds,
        status: "completed",
      };
    }

    setSaving(match.id);

    const { error } = await supabase
      .from("matches")
      .update(updateData)
      .eq("id", match.id);

    if (error) {
      setError(error.message);
    } else {
      await loadData();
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

  // DAY 1 STANDINGS — ORIGINAL SCORING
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

  // DAY 2 TEAM STANDINGS — DEATHMATCH POINTS ONLY
  const day2Standings: Day2Standing[] = teams
    .map((team) => {
      let points = 0;
      let matchesPlayed = 0;

      day2Matches.forEach((match) => {
        if (match.status !== "completed") return;

        if (match.team1_id === team.id) {
          points += match.team1_kills;
          matchesPlayed++;
        }

        if (match.team2_id === team.id) {
          points += match.team2_kills;
          matchesPlayed++;
        }
      });

      return { team, points, matchesPlayed };
    })
    .filter((item) => item.matchesPlayed > 0)
    .sort(
      (a, b) =>
        b.points - a.points ||
        a.team.team_number - b.team.team_number
    );

  // QUALIFY TOP FOUR FROM DAY 1
  const qualifyTopFour = async () => {
    setError("");
    setSuccess("");

    if (!day1Complete) {
      setError("All 10 Day 1 matches must be completed first.");
      return;
    }

    if (standings.length < 4 || day2Matches.length !== 6) {
      setError("Could not find the required teams or six Day 2 fixtures.");
      return;
    }

    if (day2HasResults) {
      setError("Day 2 results have started. Qualification cannot be changed.");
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

    const [rank1, rank2, rank3, rank4] = top4.map((item) => item.team);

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
      setSuccess("Top four qualified successfully. Day 2 fixtures updated.");
    } catch (err) {
      setError(
        `Qualification could not fully complete: ${
          err instanceof Error ? err.message : "Unknown error"
        }. Reload and check the fixtures before retrying.`
      );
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

          <label className="mb-2 block text-sm text-slate-300">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mb-4 w-full rounded-lg border border-slate-600 bg-[#07111c] p-3 text-white outline-none focus:border-cyan-400"
            placeholder="Admin email"
          />

          <label className="mb-2 block text-sm text-slate-300">Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mb-5 w-full rounded-lg border border-slate-600 bg-[#07111c] p-3 text-white outline-none focus:border-cyan-400"
            placeholder="Password"
          />

          {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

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

  const renderDay2Match = (match: Match) => {
    const team1 = teams.find((team) => team.id === match.team1_id);
    const team2 = teams.find((team) => team.id === match.team2_id);

    const team1Total =
      match.team1_player1_kills + match.team1_player2_kills;
    const team2Total =
      match.team2_player1_kills + match.team2_player2_kills;

    const playerInput = (
      label: string,
      field: keyof Match,
      value: number
    ) => (
      <label className="block text-xs text-slate-400">
        {label}
        <input
          type="number"
          min="0"
          step="1"
          value={value}
          onChange={(e) =>
            updateMatch(match.id, field, Math.max(0, Number(e.target.value)))
          }
          className="mt-2 w-full rounded-lg border border-slate-600 bg-[#101e2d] p-3 text-lg font-bold text-white"
        />
      </label>
    );

    return (
      <div
        key={match.id}
        className="rounded-xl border border-slate-700 bg-[#101e2d] p-5"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold">
              MATCH {String(match.match_number).padStart(2, "0")}
            </p>
            <p className="text-xs text-slate-400">{match.stage}</p>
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
          <div className="rounded-lg bg-[#07111c] p-4">
            <p className="mb-3 font-bold text-cyan-300">
              {getTeamName(match.team1_id, match.team1_label)}
            </p>
            {team1 ? (
              <div className="grid grid-cols-2 gap-3">
                {playerInput(
                  team1.player1_name,
                  "team1_player1_kills",
                  match.team1_player1_kills
                )}
                {playerInput(
                  team1.player2_name,
                  "team1_player2_kills",
                  match.team1_player2_kills
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Waiting for qualification</p>
            )}
            <p className="mt-4 text-lg font-black text-white">
              TEAM POINT: <span className="text-cyan-300">{team1Total} / 40</span>
            </p>
          </div>

          <div className="rounded-lg bg-[#07111c] p-4">
            <p className="mb-3 font-bold text-cyan-300">
              {getTeamName(match.team2_id, match.team2_label)}
            </p>
            {team2 ? (
              <div className="grid grid-cols-2 gap-3">
                {playerInput(
                  team2.player1_name,
                  "team2_player1_kills",
                  match.team2_player1_kills
                )}
                {playerInput(
                  team2.player2_name,
                  "team2_player2_kills",
                  match.team2_player2_kills
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Waiting for qualification</p>
            )}
            <p className="mt-4 text-lg font-black text-white">
              TEAM POINT: <span className="text-cyan-300">{team2Total} / 40</span>
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-400">
            Winner:{" "}
            <strong className="text-white">
              {team1Total === 40
                ? team1?.player1_name
                  ? `TEAM ${String(team1.team_number).padStart(2, "0")}`
                  : "Team 1"
                : team2Total === 40
                ? team2?.player1_name
                  ? `TEAM ${String(team2.team_number).padStart(2, "0")}`
                  : "Team 2"
                : "Not decided"}
            </strong>
          </p>
          <button
            onClick={() => saveResult(match)}
            disabled={
              saving === match.id ||
              !team1 ||
              !team2 ||
              match.status === "completed"
            }
            className="flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Save size={16} />
            {saving === match.id ? "SAVING..." : "SAVE RESULT"}
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Enter both players' kills. One team must reach exactly 40 to complete
          the match.
        </p>
      </div>
    );
  };

  const renderClassicMatch = (match: Match) => (
    <div
      key={match.id}
      className="rounded-xl border border-slate-700 bg-[#101e2d] p-5"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold">
            MATCH {String(match.match_number).padStart(2, "0")}
          </p>
          <p className="text-xs text-slate-400">{match.stage}</p>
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
            label: getTeamName(match.team1_id, match.team1_label),
            kills: "team1_kills" as const,
            rounds: "team1_rounds" as const,
          },
          {
            label: getTeamName(match.team2_id, match.team2_label),
            kills: "team2_kills" as const,
            rounds: "team2_rounds" as const,
          },
        ].map((side, index) => (
          <div key={index} className="rounded-lg bg-[#07111c] p-4">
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
                      Math.max(0, Number(e.target.value))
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
                      Math.max(0, Number(e.target.value))
                    )
                  }
                  className="mt-2 w-full rounded-lg border border-slate-600 bg-[#101e2d] p-3 text-lg font-bold text-white"
                />
              </label>
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Points: {match[side.kills] + match[side.rounds] * 5}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          Total points:{" "}
          <strong className="text-white">
            {match.team1_kills + match.team1_rounds * 5} :{" "}
            {match.team2_kills + match.team2_rounds * 5}
          </strong>
        </p>
        <button
          onClick={() => saveResult(match)}
          disabled={saving === match.id}
          className="flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
        >
          <Save size={16} />
          {saving === match.id ? "SAVING..." : "SAVE RESULT"}
        </button>
      </div>
    </div>
  );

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

        {/* DAY 1 QUALIFICATION — ORIGINAL SYSTEM */}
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
                : `${
                    day1Matches.filter((m) => m.status === "completed").length
                  } / 10 MATCHES COMPLETED`}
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
                        TEAM {String(standing.team.team_number).padStart(2, "0")}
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
        </section>

        {/* DAY 2 DEATHMATCH STANDINGS */}
        <section className="mb-10 rounded-2xl border border-amber-500/30 bg-[#101e2d] p-5 md:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-amber-400">
                <Target size={20} />
                <span className="text-xs font-bold tracking-widest">
                  TEAM DEATHMATCH
                </span>
              </div>
              <h2 className="mt-2 text-2xl font-black">
                DAY 2 — STANDINGS
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Top three teams advance. Fourth place is eliminated.
              </p>
            </div>
            <span className="rounded-full bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-400">
              {day2Matches.filter((m) => m.status === "completed").length} / 6
              MATCHES COMPLETED
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left">
              <thead>
                <tr className="border-b border-slate-700 text-xs text-slate-400">
                  <th className="px-3 py-3">RANK</th>
                  <th className="px-3 py-3">TEAM</th>
                  <th className="px-3 py-3 text-center">MATCHES</th>
                  <th className="px-3 py-3 text-right">POINTS</th>
                  <th className="px-3 py-3 text-right">STATUS</th>
                </tr>
              </thead>
              <tbody>
                {day2Standings.map((item, index) => (
                  <tr key={item.team.id} className="border-b border-slate-800">
                    <td className="px-3 py-4 font-black">#{index + 1}</td>
                    <td className="px-3 py-4">
                      <p className="font-bold">
                        TEAM {String(item.team.team_number).padStart(2, "0")}
                      </p>
                      <p className="text-xs text-slate-400">
                        {item.team.player1_name} & {item.team.player2_name}
                      </p>
                    </td>
                    <td className="px-3 py-4 text-center">
                      {item.matchesPlayed}
                    </td>
                    <td className="px-3 py-4 text-right font-black text-amber-300">
                      {item.points}
                    </td>
                    <td className="px-3 py-4 text-right text-xs font-bold">
                      {day2Matches.every((m) => m.status === "completed") ? (
                        index < 3 ? (
                          <span className="text-green-400">ADVANCES</span>
                        ) : (
                          <span className="text-red-400">ELIMINATED</span>
                        )
                      ) : (
                        <span className="text-slate-500">PROVISIONAL</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {day2Standings.length === 0 && (
              <p className="py-5 text-sm text-slate-500">
                Day 2 standings will appear after results are saved.
              </p>
            )}
          </div>
          <p className="mt-4 text-xs text-slate-400">
            Deathmatch scoring: each team's points are the combined kills of
            both players. First team to reach 40 wins.
          </p>
        </section>

        {/* DAY 1 — ORIGINAL MATCH INPUTS */}
        <section className="mb-10">
          <h2 className="mb-4 border-b border-slate-700 pb-3 text-xl font-bold">
            DAY 01 <span className="ml-3 text-sm font-normal text-slate-400">LEAGUE STAGE</span>
          </h2>
          <div className="space-y-4">
            {matches
              .filter((match) => match.day === 1)
              .map(renderClassicMatch)}
          </div>
        </section>

        {/* DAY 2 — PLAYER KILL INPUTS */}
        <section className="mb-10">
          <h2 className="mb-4 border-b border-slate-700 pb-3 text-xl font-bold">
            DAY 02{" "}
            <span className="ml-3 text-sm font-normal text-amber-400">
              TEAM DEATHMATCH — FIRST TO 40
            </span>
          </h2>
          <div className="space-y-4">
            {day2Matches.map(renderDay2Match)}
          </div>
        </section>

        {/* DAY 3 — ORIGINAL MATCH INPUTS */}
        <section className="mb-10">
          <h2 className="mb-4 border-b border-slate-700 pb-3 text-xl font-bold">
            DAY 03{" "}
            <span className="ml-3 text-sm font-normal text-slate-400">
              PLAYOFFS & FINAL
            </span>
          </h2>
          <div className="space-y-4">
            {matches
              .filter((match) => match.day === 3)
              .map(renderClassicMatch)}
          </div>
        </section>
      </div>
    </div>
  );
}
