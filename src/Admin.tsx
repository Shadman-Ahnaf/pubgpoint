
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { LockKeyhole, Save, LogOut, ArrowLeft } from "lucide-react";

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

export default function Admin() {
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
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

  useEffect(() => {
    if (userId !== ADMIN_UID) return;

    const load = async () => {
      setLoading(true);
      setError("");

      const [teamResult, matchResult] = await Promise.all([
        supabase.from("teams").select("*").order("team_number"),
        supabase.from("matches").select("*").order("match_number"),
      ]);

      if (teamResult.error || matchResult.error) {
        setError(
          teamResult.error?.message ||
          matchResult.error?.message ||
          "Could not load tournament data."
        );
      } else {
        setTeams(teamResult.data ?? []);
        setMatches(matchResult.data ?? []);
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
              <p className="text-sm text-slate-400">WOW Tournament Control</p>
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

          <a href="/" className="mt-5 block text-center text-sm text-slate-400 hover:text-white">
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
              Enter and update match results.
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

        {[1, 2, 3].map((day) => (
          <section key={day} className="mb-10">
            <h2 className="mb-4 border-b border-slate-700 pb-3 text-xl font-bold">
              DAY 0{day}
              <span className="ml-3 text-sm font-normal text-slate-400">
                {day === 1 ? "LEAGUE STAGE" : day === 2 ? "SURVIVAL STAGE" : "PLAYOFFS & FINAL"}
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
                            Points:{" "}
                            {match[side.kills] + match[side.rounds] * 5}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-400">
                        Total points:{" "}
                        <strong className="text-white">
                          {match.team1_kills + match.team1_rounds * 5}
                          {" : "}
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
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
