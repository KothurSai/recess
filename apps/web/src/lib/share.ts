/**
 * Links people post for others to open later. The free server may be asleep by then, so they go through the
 * always-on waiting room (public/wake) when it has an address. Room invites don't: the server is awake for those.
 */
const DOOR = ((import.meta.env.VITE_SHARE_URL as string | undefined) ?? '').replace(/\/$/, '');
export const shareHost = DOOR ? new URL(DOOR).host : location.host;
export const shareLink = (path: string) => (DOOR ? `${DOOR}/?to=${encodeURIComponent(path)}` : `${location.origin}${path}`);
