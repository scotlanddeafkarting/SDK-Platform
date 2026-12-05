import { demoStandings, demoTeamStandings } from '@/lib/demo-data';

const medal = (p: number) => (p === 1 ? 'bg-amber-400 text-ink' : p === 2 ? 'bg-slate-300 text-ink' : p === 3 ? 'bg-amber-700 text-white' : 'bg-navy text-white');

export function StandingsTable({ limit }: { limit?: number }) {
  const rows = limit ? demoStandings.slice(0, limit) : demoStandings;
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
      <table className="w-full min-w-[560px] text-left text-sm">
        <caption className="sr-only">Driver championship standings (demonstration data)</caption>
        <thead className="bg-navy text-white">
          <tr><th scope="col" className="px-4 py-3">Pos</th><th scope="col" className="px-4 py-3">Driver</th><th scope="col" className="px-4 py-3">Team</th><th scope="col" className="px-4 py-3 text-right">Wins</th><th scope="col" className="px-4 py-3 text-right">Podiums</th><th scope="col" className="px-4 py-3 text-right">Points</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {rows.map((r) => (
            <tr key={r.pos} className="hover:bg-mist">
              <td className="px-4 py-3"><span className={`font-display inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${medal(r.pos)}`}>{r.pos}</span></td>
              <td className="px-4 py-3 font-semibold">{r.driver}</td>
              <td className="px-4 py-3 text-slate-600">{r.team}</td>
              <td className="px-4 py-3 text-right">{r.wins}</td>
              <td className="px-4 py-3 text-right">{r.podiums}</td>
              <td className="font-display px-4 py-3 text-right font-bold">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TeamTable() {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Team championship standings (demonstration data)</caption>
        <thead className="bg-navy text-white"><tr><th scope="col" className="px-4 py-3">Pos</th><th scope="col" className="px-4 py-3">Team</th><th scope="col" className="px-4 py-3 text-right">Points</th></tr></thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {demoTeamStandings.map((t) => (
            <tr key={t.pos}><td className="px-4 py-3 font-bold">{t.pos}</td><td className="px-4 py-3 font-semibold">{t.team}</td><td className="font-display px-4 py-3 text-right font-bold">{t.points}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
