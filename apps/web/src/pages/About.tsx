import { Link } from 'react-router-dom';
import { PageHeader, Button } from '@/components/ui';
import { MAKER, SocialIcon, outside } from '@/components/Footer';
import { AvatarArt } from '@/components/art/avatars';
import { useUi } from '@/stores/ui';

export default function About() {
  const setBug = useUi((s) => s.setBugOpen);
  return (
    <div className="max-w-3xl space-y-10">
      <PageHeader title="About Recess" sub="The games we played between classes, on the street and on the back page of every notebook, live with friends." />
      <section className="flex flex-wrap items-end gap-3" aria-hidden>{['kite', 'top', 'tiffin', 'marble', 'pawn', 'bell'].map((a) => <AvatarArt key={a} avatar={a} className="size-16 sm:size-20" />)}</section>
      <section className="panel p-6">
        <h2 className="font-display text-3xl font-extrabold">Who made this</h2>
        <p className="mt-2 text-ink-2">Recess is designed and built by <b className="text-ink">{MAKER.name}</b>. Ideas, bugs and high scores are all welcome.</p>
        <ul className="mt-5 space-y-2.5">
          {MAKER.links.map((l) => (
            <li key={l.label}>
              <a href={l.href} {...outside(l.href)} className="flex items-center gap-3 rounded-xl border-2 border-rule px-4 py-3 transition hover:border-[var(--edge)] hover:bg-hi hover:text-hi-ink">
                <SocialIcon>{l.icon}</SocialIcon><span className="font-bold">{l.label}</span><span className="ml-auto truncate text-sm">{l.handle}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="font-display text-3xl font-extrabold">Found a bug?</h2>
        <p className="mb-4 mt-2 text-ink-2">Telling us would greatly help in improving the site :)</p>
        <Button variant="highlight" onClick={() => setBug(true)}>Report a bug</Button>
      </section>
      <section className="text-sm text-ink-2">
        <h2 className="font-display text-xl font-extrabold text-ink">Credits</h2>
        <p className="mt-2">Game cards and characters are drawn for Recess. Stickers are based on Fluent Emoji by Microsoft (MIT licence). The announcer’s lines were recorded with Kokoro, an open speech model (Apache 2.0). Fonts: Shrikhand, Bricolage Grotesque, Figtree and Caveat (SIL Open Font Licence).</p>
        <p className="mt-3"><Link to="/legal" className="font-semibold underline">Terms and privacy</Link></p>
      </section>
    </div>
  );
}
