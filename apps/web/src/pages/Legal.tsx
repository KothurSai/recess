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
        <p>Don’t cheat, harass other players, spam the chat, or use offensive names. Players can block and report each other.</p>
        <p>Moderators can warn players, mute them in chat, reset a name or bio, and suspend or close accounts that break these rules. You’re told why, every decision is written down, and you can appeal a suspension from the page you see when you sign in. The one thing the system does on its own is pause your chat for five minutes if you flood a room with messages.</p>
        <p>RECESS is a free hobby project provided as is, without guarantees of uptime. Games may occasionally be interrupted, for example when the server restarts.</p>
        <p>Some opponents are bots. They always carry a “Bot” label, follow the same rules as you and only see what a player in their seat would see. You choose Easy, Medium or Hard before the game. Games against bots give some XP, which counts on the All time leaderboard, but no weekly or season points.</p>
        <p>Rooms can be private, which people join with a code or link, or public, which anyone can find and join. The person who opened the room can switch between the two.</p>
        <p>Coins are play money. They can’t be bought, sold, cashed out or exchanged for anything outside the game. In some rooms, private or public, players can agree to stake coins on a game; you’re always asked first, and the winner takes them.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">What we store</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li><strong>Guests:</strong> the name and avatar you pick, and your games, scores and XP. Guests appear on the leaderboards, marked as guests.</li>
          <li><strong>Accounts:</strong> your username, display name, avatar, bio, email address and a securely hashed password (we never see or store the password itself). If you sign in with Google, we receive your name, email and a Google account ID.</li>
          <li><strong>Gameplay:</strong> match results, scores, statistics, XP, coins, achievements and leaderboard positions, including how you do against bots. For two weeks after a game we also remember which questions and words you were given, so they don’t come round again. Your profile, record and place on the leaderboards can be seen by other players.</li>
          <li><strong>Social:</strong> your friends list, friend requests, blocks, and any reports you send.</li>
          <li><strong>Chat:</strong> room chat is shown only to people in that room and is not saved to our database. It disappears when the room closes. One exception: if someone reports a player from the room, that player’s last few messages are kept with the report so a moderator can judge it.</li>
          <li><strong>Replays:</strong> the moves of most finished games, for up to 30 days. Only the people who played can watch, unless one of them shares a link.</li>
          <li><strong>Bug reports:</strong> what you write, the page and game you were on, and your browser and screen size, so the problem can be found.</li>
          <li><strong>Security and moderation:</strong> the browsers you’re signed in with and when they were last used, decisions moderators made about your account, and your appeals. We also look for unusual coin movements between accounts; a person checks before anything happens.</li>
          <li><strong>Devices:</strong> your device type and browser, such as “Chrome on Android”, saved with each sign-in. Moderators see only totals across all players. We don’t save your IP address or location with them, though our hosting provider may keep short-lived connection logs.</li>
        </ul>
        <p>Your email is used only for signing in and password resets, and is never shown to other players. We don’t check it when you sign up, so make sure it’s right: a wrong address can’t receive a reset link. We don’t sell your data, show ads, or use tracking or analytics cookies.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Cookies and local storage</h2>
        <p>One cookie keeps you signed in, and a second one lasts a few minutes while you enter a sign-in code. Your browser also remembers your theme, sound setting and favourite games on your own device.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Your choices</h2>
        <p>
          You can edit your profile, hide your online status and turn off friend requests in <Link to="/settings" className="font-semibold underline">Settings</Link>.
          You can also download everything we hold about you there, see where you’re signed in, and turn on two-step sign-in.
          You can delete your account at any time; this permanently removes your profile, friends, statistics and match history.
          Guest profiles that haven’t been used for 14 days are deleted automatically, along with their scores. An admin can also delete a guest sooner, for example for an offensive name.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">Where your data lives</h2>
        <p>RECESS runs on cloud hosting and a managed PostgreSQL database. Connections are encrypted with HTTPS.</p>
      </section>
    </article>
  );
}
