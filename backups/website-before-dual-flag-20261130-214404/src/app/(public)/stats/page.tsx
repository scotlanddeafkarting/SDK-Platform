import { Flag, Gauge, Trophy, Users } from 'lucide-react';
import { DemoBadge } from '@/components/DemoBadge';
import { PublicPageHero } from '@/components/PublicPageHero';
import { DEMO_ROUNDS_HELD, demoLeagueStats } from '@/lib/demo-data';

export const metadata = { title: 'Stats' };

const medal = (p: number) => (p === 1 ? 'bg-amber-400 text-black' : p === 2 ? 'bg-slate-300 text-black' : p === 3 ? 'bg-amber-700 text-white' : 'bg-[#0a1d4a] text-white ring-1 ring-saltire-light/40');

export default function StatsPage() {
  const rows = [...demoLeagueStats].sort((a, b) => b.points - a.points).map((r, i) => ({ ...r, pos: i + 1, ratio: Math.round((r.attended / DEMO_ROUNDS_HELD) * 100) }));
  const avgAttendance = Math.round(rows.reduce((s, r) => s + r.ratio, 0) / rows.length);
  const totalDnf = rows.reduce((s, r) => s + r.dnf, 0);
  const totalDns = rows.reduce((s, r) => s + r.dns, 0);

  const summary = [
    { icon: <Flag className="h-7 w-7" aria-hidden="true" />, label: 'Rounds held', value: DEMO_ROUNDS_HELD },
    { icon: <Users className="h-7 w-7" aria-hidden="true" />, label: 'Drivers in league', value: rows.length },
    { icon: <Gauge className="h-7 w-7" aria-hidden="true" />, label: 'Average attendance', value: `${avgAttendance}%` },
    { icon: <Trophy className="h-7 w-7" aria-hidden="true" />, label: 'DNS / DNF this season', value: `${totalDns} / ${totalDnf}` },
  ];

  return (
    <div className="bg-[#040a18] text-white">
      <PublicPageHero eyebrow="Stats" title="League Stats" intro="Championship points, starts, DNS, DNF and attendance for every driver in the SDK league." />

      <section aria-label="Season summary" className="sdk-feature-strip border-b border-saltire/60 bg-[#06102a]">
        <ul className="mx-auto grid max-w-[1500px] gap-5 px-6 py-4 sm:grid-cols-2 lg:grid-cols-4 lg:px-12">
          {summary.map((s, i) => (
            <li key={s.label} className={`flex items-center gap-4 ${i > 0 ? 'lg:border-l lg:border-white/20 lg:pl-8' : ''}`}>
              <span className="text-saltire-light">{s.icon}</span>
              <div><p className="font-display text-2xl font-black">{s.value}</p><h2 className="text-sm text-white/80">{s.label}</h2></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-[1500px] px-6 py-10 lg:px-12">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-black uppercase">2026 League Table</h2>
          <DemoBadge />
        </div>
        <div className="overflow-x-auto rounded-xl border border-[#263c55] bg-[#0b182a]">
          <table className="w-full min-w-[860px] text-left text-sm">
            <caption className="sr-only">2026 league table with points, starts, DNS, DNF and attendance (demonstration data)</caption>
            <thead className="bg-[#101f33] text-xs uppercase tracking-wide text-white/75">
              <tr>
                {['Pos', 'Driver', 'Team', 'Points', 'Starts', 'DNS', 'DNF', 'Attended', 'Attendance ratio'].map((h, i) => (
                  <th key={h} scope="col" className={`px-4 py-3 font-semibold ${i >= 3 && i <= 7 ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {rows.map((r) => (
                <tr key={r.driver} className="hover:bg-white/5">
                  <td className="px-4 py-3"><span className={`font-display inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-black ${medal(r.pos)}`}>{r.pos}</span></td>
                  <td className="px-4 py-3 font-semibold">{r.driver}</td>
                  <td className="px-4 py-3 text-white/75">{r.team}</td>
                  <td className="font-display px-4 py-3 text-right text-lg font-black">{r.points}</td>
                  <td className="px-4 py-3 text-right">{r.starts}</td>
                  <td className={`px-4 py-3 text-right ${r.dns ? 'font-semibold text-amber-300' : 'text-white/60'}`}>{r.dns}</td>
                  <td className={`px-4 py-3 text-right ${r.dnf ? 'font-semibold text-red-300' : 'text-white/60'}`}>{r.dnf}</td>
                  <td className="px-4 py-3 text-right">{r.attended}/{DEMO_ROUNDS_HELD}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 w-32 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                        <div className={`h-full rounded-full ${r.ratio >= 90 ? 'bg-emerald-400' : r.ratio >= 70 ? 'bg-saltire-light' : 'bg-amber-400'}`} style={{ width: `${r.ratio}%` }} />
                      </div>
                      <span className="w-10 font-semibold">{r.ratio}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="mt-6 grid gap-3 rounded-xl border border-[#263c55] bg-[#0b182a] p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="font-bold text-saltire-light">Points</dt><dd className="text-white/80">Championship points scored this season.</dd></div>
          <div><dt className="font-bold text-amber-300">DNS — Did Not Start</dt><dd className="text-white/80">Attended but did not start the race.</dd></div>
          <div><dt className="font-bold text-red-300">DNF — Did Not Finish</dt><dd className="text-white/80">Started but did not finish the race.</dd></div>
          <div><dt className="font-bold text-emerald-300">Attendance ratio</dt><dd className="text-white/80">Rounds attended ÷ rounds held, as a percentage.</dd></div>
        </dl>
        <p className="mt-4 text-sm text-white/60">Points systems and attendance rules are set by SDK each season. Official results come from the circuit timing system.</p>
      </section>
    </div>
  );
}
