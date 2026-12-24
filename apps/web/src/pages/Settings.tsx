import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Input, Modal, PageHeader, Segmented, Toggle } from '@/components/ui';
import { AvatarPicker } from '@/components/GuestForm';
import { api, type AuthUser } from '@/lib/api';
import { useAuthActions, useMe } from '@/stores/auth';
import { useUi, type Theme } from '@/stores/ui';

interface ServerSettings { theme: Theme; sound: boolean; allowFriendRequests: boolean; showOnline: boolean }

import { NameField } from '@/components/NameField';
export default function Settings() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { logout, setUser } = useAuthActions();
  const ui = useUi();
  const { data: s } = useQuery({ queryKey: ['settings'], queryFn: () => api<{ settings: ServerSettings }>('/api/me/settings').then((r) => r.settings) });
  const [displayName, setDisplayName] = useState(me?.displayName ?? '');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState(me?.avatar ?? 'fox');
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current: '', password: '' });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!me) return;
    void api<{ bio: string }>(`/api/users/${me.username}`).then((p) => setBio(p.bio)).catch(() => undefined);
  }, [me]);

  const patchSettings = async (patch: Partial<ServerSettings>) => {
    try {
      const r = await api<{ settings: ServerSettings }>('/api/me/settings', { method: 'PATCH', body: patch });
      qc.setQueryData(['settings'], r.settings);
    } catch (e) {
      ui.toast({ title: (e as Error).message, tone: 'bad' });
    }
  };
  if (!me) return null;

  return (
    <div className="max-w-2xl space-y-12">
      <PageHeader title="Settings" />

      <section className="space-y-5" aria-labelledby="prof-h">
        <h2 id="prof-h" className="font-display text-2xl font-bold">Profile</h2>
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              const r = await api<{ user: AuthUser }>('/api/me', { method: 'PATCH', body: { displayName, avatar, ...(me.isGuest ? {} : { bio }) } });
              setUser(r.user);
              qc.invalidateQueries({ queryKey: ['profile'] });
              ui.toast({ title: 'Profile saved', tone: 'good' });
            } catch (err) {
              ui.toast({ title: (err as Error).message, tone: 'bad' });
            } finally {
              setSaving(false);
            }
          }}
        >
          <NameField label="Display name" hint="No two players share a name." value={displayName} onChange={setDisplayName} current={me.displayName} required />
          {!me.isGuest && (
            <Field label="Bio" hint="Up to 160 characters. Shown on your profile.">
              {(id) => <Input id={id} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} placeholder="Undefeated hand cricket captain, class of ’09" />}
            </Field>
          )}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink-2">Avatar</p>
            <AvatarPicker value={avatar} onChange={setAvatar} />
          </div>
          <Button type="submit" loading={saving}>Save profile</Button>
        </form>
      </section>

      <section className="space-y-3" aria-labelledby="look-h">
        <h2 id="look-h" className="font-display text-2xl font-bold">Look and sound</h2>
        <div className="flex items-center justify-between gap-4">
          <span className="font-semibold">Theme</span>
          <Segmented
            label="Theme"
            value={ui.theme}
            onChange={(t) => {
              ui.setTheme(t);
              void patchSettings({ theme: t });
            }}
            options={[{ value: 'light', label: 'Notebook' }, { value: 'dark', label: 'Chalkboard' }, { value: 'system', label: 'System' }]}
          />
        </div>
        <Toggle label="Sound effects" checked={ui.sound} onChange={(v) => { ui.setSound(v); void patchSettings({ sound: v }); }} />
      </section>

      {!me.isGuest && s && (
        <section className="space-y-1" aria-labelledby="priv-h">
          <h2 id="priv-h" className="mb-2 font-display text-2xl font-bold">Privacy</h2>
          <Toggle label="Show when I’m online" hint="Friends see a green dot and which room you’re in." checked={s.showOnline} onChange={(v) => void patchSettings({ showOnline: v })} />
          <Toggle label="Allow friend requests" checked={s.allowFriendRequests} onChange={(v) => void patchSettings({ allowFriendRequests: v })} />
          <p className="pt-2 text-sm text-ink-3">Your email is never shown to other players. Manage blocked players on the <Link to="/friends" className="underline">Friends</Link> page.</p>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="acc-h">
        <h2 id="acc-h" className="font-display text-2xl font-bold">Account</h2>
        {me.isGuest ? (
          <div className="rounded-2xl bg-hi/50 p-4">
            <p>You’re playing as a guest. Create an account to keep XP, streaks and friends — you keep this name and seat.</p>
            <Link to="/register" className="mt-3 inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-paper">Create account</Link>
          </div>
        ) : (
          <>
            <p className="text-ink-2">
              Signed in as <strong>@{me.username}</strong>
              {me.email && <> ({me.email})</>}
              {me.googleLinked && ', linked to Google'}
            </p>
            <form
              className="space-y-3 rounded-2xl border-2 border-rule p-4"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api('/api/auth/password', { body: me.hasPassword ? pw : { password: pw.password } });
                  setPw({ current: '', password: '' });
                  ui.toast({ title: 'Password updated', tone: 'good' });
                } catch (err) {
                  ui.toast({ title: (err as Error).message, tone: 'bad' });
                }
              }}
            >
              <p className="font-semibold">{me.hasPassword ? 'Change password' : 'Set a password'}</p>
              {me.hasPassword && <Input type="password" placeholder="Current password" aria-label="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />}
              <Input type="password" placeholder="New password (8+ characters)" aria-label="New password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} minLength={8} autoComplete="new-password" required />
              <Button type="submit" variant="secondary" size="sm">Update password</Button>
            </form>
          </>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
          >
            Sign out
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete my account</Button>
        </div>
      </section>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete your account?">
        <p className="text-ink-2">This permanently removes your profile, friends, statistics, achievements and match history. It can’t be undone.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Keep my account</Button>
          <Button
            variant="danger"
            loading={deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                await api('/api/me', { method: 'DELETE' });
                await logout().catch(() => undefined);
                navigate('/');
              } catch (err) {
                ui.toast({ title: (err as Error).message, tone: 'bad' });
                setDeleting(false);
              }
            }}
          >
            Delete permanently
          </Button>
        </div>
      </Modal>
    </div>
  );
}
