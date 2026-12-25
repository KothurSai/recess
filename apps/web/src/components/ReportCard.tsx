import { getGame, masteryFor } from '@recess/shared';

interface Side { played: number; wins: number }
export interface ReportCardData {
  totals: { played: number; people: Side & { losses: number; draws: number; winRate: number }; bots: Side & { winRate: number }; practice: number; winStreak: number; bestWinStreak: number; daysPlayed: number };
  games: { gameId: string; people: Side & { losses: number; draws: number }; bots: Side; practice: number; total: number; bestScore: number; bestWinStreak: number; mastery: number }[];
}

const won = (s: Side) => (s.played ? `${s.wins} of ${s.played}` : '–');

/** Someone's record: against people and against bots, side by side. Sized by its container, so it also fits a pop-up. */
export function ReportCard({ card, guest }: { card: ReportCardData; guest?: boolean }) {
  const { totals: t, games } = card;
  return (
    <section aria-labelledby="rc-h" className="@container overflow-hidden rounded-3xl border-2 border-[var(--edge)] bg-paper-2 shadow-[0_4px_0_var(--edge)]">
      <h2 id="rc-h" className="border-b-2 border-[var(--edge)] bg-hi px-5 py-3 font-display text-2xl font-extrabold text-hi-ink">Report card</h2>
      <dl className="grid grid-cols-2 divide-x-2 divide-rule border-b-2 border-rule">
        {([['Games played', t.played], ['Best winning streak', t.bestWinStreak]] as const).map(([l, v]) => (
          <div key={l} className="px-5 py-4">
            <dt className="text-sm text-ink-3">{l}</dt>
            <dd className="font-hand text-5xl font-bold leading-none">{v}</dd>
          </div>
        ))}
      </dl>
      <table className="w-full table-fixed text-left">
        <caption className="sr-only">Results against people and against bots</caption>
        <thead>
          <tr className="text-sm text-ink-3">
            <td className="w-[40%] px-5 pt-3"><span className="sr-only">Opponent</span></td>
            <th scope="col" className="pt-3 font-semibold">Played</th>
            <th scope="col" className="pt-3 font-semibold">Won</th>
            <th scope="col" className="pt-3 font-semibold">Win rate</th>
          </tr>
        </thead>
        <tbody>
          {([['Against people', t.people], ['Against bots', t.bots]] as const).map(([l, s]) => (
            <tr key={l}>
              <th scope="row" className="px-5 py-2 font-semibold">{l}</th>
              <td className="font-hand text-3xl font-bold">{s.played}</td>
              <td className="font-hand text-3xl font-bold">{s.wins}</td>
              <td className="font-hand text-3xl font-bold">{s.played ? `${s.winRate}%` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(t.people.played > 0 || t.practice > 0) && (
        <p className="px-5 pb-3 text-sm text-ink-2">
          {[t.people.played > 0 && `Against people: ${t.people.losses} lost, ${t.people.draws} drawn.`, t.practice > 0 && `Practice runs: ${t.practice}.`].filter(Boolean).join(' ')}
        </p>
      )}
      {games.length > 0 && (
        <table className="w-full table-fixed border-t-2 border-rule text-left">
          <caption className="sr-only">Record in each game</caption>
          <thead>
            <tr className="align-bottom text-sm text-ink-3">
              <th scope="col" className="w-[44%] px-5 py-2 font-semibold @xl:w-[34%]">Subject</th>
              <th scope="col" className="py-2 pr-2 font-semibold">Beat people</th>
              <th scope="col" className="py-2 pr-2 font-semibold">Beat bots</th>
              <th scope="col" className="hidden py-2 pr-2 font-semibold @xl:table-cell">Best score</th>
              {!guest && <th scope="col" className="hidden py-2 pr-5 font-semibold @xl:table-cell">Mastery</th>}
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={g.gameId} className="border-t border-rule">
                <th scope="row" className="px-5 py-2 font-semibold">
                  {getGame(g.gameId)?.meta.name ?? g.gameId}
                  {g.practice > 0 && <span className="block text-sm font-normal text-ink-3">{g.practice} practice {g.practice === 1 ? 'run' : 'runs'}</span>}
                  <span className="block text-sm font-normal text-ink-3 @xl:hidden">Best score {g.bestScore}{!guest && `, ${masteryFor(g.mastery).name}`}</span>
                </th>
                <td className="py-2 pr-2">{won(g.people)}</td>
                <td className="py-2 pr-2">{won(g.bots)}</td>
                <td className="hidden py-2 pr-2 @xl:table-cell">{g.bestScore}</td>
                {!guest && <td className="hidden py-2 pr-5 font-semibold @xl:table-cell">{masteryFor(g.mastery).name}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
