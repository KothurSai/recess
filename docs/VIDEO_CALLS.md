# Video calls

## What works now, with nothing to set up

In a private room with at least two people, **Video call** (highlighted in Truth or Dare, Dumb Charades, Antakshari and similar games) opens a new Google Meet or Zoom call. Paste its link once and everyone in the room gets a **Join call** button.

The server accepts only `https` links to Google Meet, Zoom, Teams, Whereby and Jitsi, only in private rooms. The host or whoever added the link can remove it.

## One-tap calls (optional, needs accounts only you can create)

The app would create the call itself, so nobody copies a link. Pick one.

### Google Meet

1. Open [Google Cloud Console](https://console.cloud.google.com), create a project and enable **Google Meet REST API**.
2. Set up the OAuth consent screen: app name, logo, your site's address, privacy policy link (`/legal`).
3. Add the scope `https://www.googleapis.com/auth/meetings.space.created`. Google lists it as **sensitive**, so the app needs Google's verification before anyone outside your test users can use it.
4. Create an OAuth client ID (Web application). Redirect address: `https://YOUR-SITE/api/auth/google/callback`.
5. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the server.

Each host signs in with Google once. The code still to write: ask for that extra scope, then call [`spaces.create`](https://developers.google.com/workspace/meet/api/guides/meeting-spaces-overview) and pass its `meetingUri` to the existing `room:call` event.

### Zoom

1. Create a **General app** (user-managed OAuth) in the [Zoom App Marketplace](https://marketplace.zoom.us).
2. Give it permission to create meetings, and add your redirect address.
3. Submit it for Zoom's review. Until it's published, only people in your own Zoom account can use it.

Google Meet is the easier choice: sign-in with Google is already in the app.

You need a public address before either (both check it).
