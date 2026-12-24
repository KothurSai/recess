import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/ui';

/** Plain-language terms and privacy notice. Describes exactly what this codebase stores. */
export default function Legal() {
  return (
    <article className="max-w-2xl space-y-8 text-lg leading-relaxed">
      <PageHeader title="Terms and privacy" sub="The short, plain version of how RECESS works and what it keeps about you." />

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Who can play</h2>
        <p>RECESS is for people aged 18 and over. By playing as a guest or creating an account you confirm that you are 18 or older.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Playing fair and being kind</h2>
        <p>Don’t cheat, harass other players, spam the chat, or use offensive names. Players can block and report each other, and we may remove accounts that break these rules.</p>
        <p>RECESS is a free hobby project provided as is, without guarantees of uptime. Games may occasionally be interrupted, for example when the server restarts.</p>
        <p>Some opponents are bots. They always carry a “Bot” label, follow the same rules as you, only see what a player in their seat would see, and adjust to how you play. Games against bots don’t count towards leaderboards.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">What we store</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li><strong>Guests:</strong> the name and avatar you pick, and the history of games you played.</li>
          <li><strong>Accounts:</strong> your username, display name, avatar, bio, email address and a securely hashed password (we never see or store the password itself). If you sign in with Google, we receive your name, email and a Google account ID.</li>
          <li><strong>Gameplay:</strong> match results, scores, statistics, XP, achievements and leaderboard positions. We also keep track of how you do against our bots, so they can give you a good game.</li>
          <li><strong>Social:</strong> your friends list, friend requests, blocks, and any reports you send.</li>
          <li><strong>Chat:</strong> room chat is shown only to people in that room and is not saved to our database. It disappears when the room closes.</li>
        </ul>
        <p>Your email is used only for password resets and is never shown to other players. We don’t sell your data, show ads, or use tracking or analytics cookies.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Cookies and local storage</h2>
        <p>One cookie keeps you signed in. Your browser also remembers your theme, sound setting and favourite games on your own device.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Your choices</h2>
        <p>
          You can edit your profile, hide your online status and turn off friend requests in <Link to="/settings" className="font-semibold underline">Settings</Link>.
          You can delete your account there at any time; this permanently removes your profile, friends, statistics and match history.
          Guest profiles that haven’t been used for 14 days are deleted automatically.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Where your data lives</h2>
        <p>RECESS runs on cloud hosting and a managed PostgreSQL database. Connections are encrypted with HTTPS.</p>
      </section>
    </article>
  );
}
