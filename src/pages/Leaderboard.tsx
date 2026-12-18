import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Flame, Medal, Trophy, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { social, type LeaderboardEntry } from "@/lib/api";
import { Card, EmptyState, Pill, Skeleton } from "@/lib/ui";
import { cn } from "@/utils/cn";

const MEDAL_TONE = ["#B45309", "#5F7768", "#b45309"];

export default function Leaderboard() {
  const { user, ready } = useRequireAuth();
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [you, setYou] = useState<{ position: number; totalPlayers: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    social
      .leaderboard(50)
      .then((r) => {
        setRows(r.leaderboard);
        setYou(r.you);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [ready]);

  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);

  return (
    <AppShell
      title="Leaderboard"
      subtitle="Points come from correct answers: +10 for a right answer, +2 a day for keeping your streak alive."
    >
      <div className="mx-auto max-w-[940px]">
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Trophy className="h-5 w-5" />}
            title="No scores yet"
            description="Be the first on the board — answer ten questions and your name goes up."
          />
        ) : (
          <>
            {/* podium */}
            <div className="grid gap-3 sm:grid-cols-3">
              {podium.map((p, i) => (
                <motion.div
                  key={p.phone}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08, duration: 0.4 }}
                  className={cn(
                    "relative overflow-hidden rounded-[11px] border bg-surface p-5 text-center",
                    i === 0 ? "border-flag/40" : "border-line"
                  )}
                >
                  {i === 0 && (
                    <span className="absolute right-3 top-3 text-flag">
                      <Crown className="h-4 w-4" />
                    </span>
                  )}
                  <span
                    className="mx-auto grid h-12 w-12 place-items-center rounded-full text-[15px] font-semibold text-white"
                    style={{ background: MEDAL_TONE[i] }}
                  >
                    {p.name.slice(0, 1)}
                  </span>
                  <p className="mt-3 truncate text-[14px] font-semibold">{p.name}</p>
                  <p className="num mt-1 text-[22px] font-medium leading-none">{p.score}</p>
                  <p className="mt-1 text-[11.5px] text-muted">points</p>
                  <div className="mt-3 flex justify-center gap-1.5">
                    {p.streak > 0 && (
                      <Pill tone="amber">
                        <Flame className="h-2.5 w-2.5" /> {p.streak}
                      </Pill>
                    )}
                    {p.premium && <Pill tone="green">Premium</Pill>}
                  </div>
                </motion.div>
              ))}
            </div>

            {/* table */}
            <Card className="mt-4 overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="label text-muted-warm">Ranking</span>
                <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
                  <Users className="h-3 w-3" />
                  {you?.totalPlayers || rows.length} candidates
                </span>
              </div>
              <div className="overflow-x-auto">
              <table className="w-full">
                <tbody className="divide-y divide-line">
                  {rest.map((r) => {
                    const me = user?.phone === r.phone;
                    return (
                      <tr key={r.phone} className={cn(me && "bg-electric/[0.06]")}>
                        <td className="num w-12 px-4 py-2.5 text-[12px] text-muted">
                          {r.position}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-bg-deep text-[11px] font-medium">
                              {r.name.slice(0, 1)}
                            </span>
                            <span className="truncate text-[13px] font-medium">
                              {r.name}
                              {me && <span className="ml-1.5 text-[11px] text-electric">you</span>}
                            </span>
                          </div>
                        </td>
                        <td className="hidden px-2 py-2.5 sm:table-cell">
                          {r.streak > 0 && (
                            <span className="flex items-center gap-1 text-[11.5px] text-flag">
                              <Flame className="h-3 w-3" />
                              {r.streak}
                            </span>
                          )}
                        </td>
                        <td className="num px-4 py-2.5 text-right text-[13px] font-medium">
                          {r.score}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </Card>

            {you?.position && (
              <div className="mt-3 flex items-center justify-between rounded-[9px] border border-electric/30 bg-electric/[0.06] px-4 py-3">
                <span className="flex items-center gap-2 text-[13px] font-medium">
                  <Medal className="h-4 w-4 text-electric" />
                  You are #{you.position} of {you.totalPlayers}
                </span>
                <span className="text-[12px] text-muted">Keep answering to climb</span>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
