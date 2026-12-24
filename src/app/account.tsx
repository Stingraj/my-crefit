import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Field, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { useAccount } from '@/sync/account';

export default function AccountScreen() {
  const account = useAccount();
  if (!account.available) {
    return (
      <Screen onBack={goBack} title="Account">
        <Text>Accounts aren’t connected in this build. Your training is saved on this phone only.</Text>
        <Text tone="soft" style={{ marginTop: space.m }}>To keep a copy, open your profile and choose “Export my data”.</Text>
      </Screen>
    );
  }
  if (!account.ready) return <Screen onBack={goBack} title="Account"><Text tone="soft">Checking your account…</Text></Screen>;
  return account.email ? <SignedIn /> : <SignIn />;
}

type Mode = 'in' | 'up' | 'reset';
const COPY: Record<Mode, { title: string; help: string; action: string }> = {
  in: { title: 'Sign in', help: 'Your training syncs with your account.', action: 'Sign in' },
  up: { title: 'Create an account', help: 'Your training is copied to your account, so you can get it back on another phone. Only you can read it, except a session you choose to share with friends.', action: 'Create account' },
  reset: { title: 'Reset your password', help: 'We email you a link. Open it on this phone.', action: 'Send reset link' },
};

function SignIn() {
  const account = useAccount();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];
  const valid = /^\S+@\S+\.\S+$/.test(email.trim()) && (mode === 'reset' || password.length >= (mode === 'up' ? 8 : 1));
  const change = (next: Mode) => { setMode(next); setError(null); setSent(null); };

  const submit = async () => {
    setBusy(true);
    setError(null);
    if (mode === 'in') setError(await account.signIn(email, password));
    else if (mode === 'up') {
      const result = await account.signUp(email, password);
      setError(result.error);
      if (result.confirm) setSent(`Open the link we sent to ${email.trim()} on this phone to finish.`);
    } else {
      const failed = await account.sendReset(email);
      setError(failed);
      if (!failed) setSent(`If ${email.trim()} has an account, a reset link is on its way. Open it on this phone.`);
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <Screen onBack={goBack} title="Check your email" footer={<Button kind="text" title="Use a different email" onPress={() => change(mode)} />}>
        <Text>{sent}</Text>
      </Screen>
    );
  }
  return (
    <Screen onBack={goBack} title={copy.title}
      footer={
        <>
          <Button title={copy.action} busy={busy} disabled={!valid} onPress={() => void submit()} />
          <Button kind="text" title={mode === 'in' ? 'Create an account instead' : 'I already have an account'} onPress={() => change(mode === 'in' ? 'up' : 'in')} />
        </>
      }>
      <Text tone="soft">{copy.help}</Text>
      <View style={{ gap: space.l, marginTop: space.xl }}>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
        {mode === 'reset' ? null : <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} hint={mode === 'up' ? 'At least 8 characters' : undefined} />}
        {error ? <Text tone="error" accessibilityLiveRegion="assertive">{error}</Text> : null}
        {mode === 'in' ? <Button kind="text" title="I forgot my password" onPress={() => change('reset')} /> : null}
      </View>
    </Screen>
  );
}

function SignedIn() {
  const account = useAccount();
  const { data: profile } = useRepo((repo) => repo.profile());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<string | null | void>) => { setBusy(true); setError(null); try { setError((await action()) ?? null); } catch { setError('That didn’t work. Try again.'); } setBusy(false); };

  if (account.conflict) {
    return (
      <Screen onBack={goBack} title="This phone has someone else’s training">
        <Text>The training on this phone belongs to a different account. To keep both separate, nothing was uploaded.</Text>
        <View style={{ gap: space.s, marginTop: space.xl }}>
          <Button title="Use my account on this phone" busy={busy} onPress={() => void run(async () => {
            if (await confirm('Replace the training on this phone?', 'What is on this phone is deleted, including practice videos, routes and anything you are recording, and your own training is loaded. Anything the other account hasn’t uploaded is lost.', 'Replace')) await account.replaceLocalData();
          })} />
          <Button kind="quiet" title="Sign out" onPress={() => void run(() => account.signOut({ removeData: false }))} />
        </View>
      </Screen>
    );
  }

  const state = { off: 'Not running', idle: 'Up to date', syncing: 'Syncing…', error: 'Not finished' }[account.sync.status];
  return (
    <Screen onBack={goBack} title="Account"
      footer={account.sync.status !== 'syncing' && profile !== undefined ? <Button title={profile?.onboarded_at ? 'Go to Today' : 'Set up my training'} onPress={() => router.dismissTo(profile?.onboarded_at ? '/' : '/onboarding')} /> : undefined}>
      <Row title="Signed in as" detail={account.email!} />
      <Row title="Sync" detail={account.sync.message} value={state} last />
      <Button kind="quiet" title="Sync now" busy={account.sync.status === 'syncing'} onPress={() => void account.syncNow()} />
      {error ? <Text tone="error" style={{ marginTop: space.m }} accessibilityLiveRegion="assertive">{error}</Text> : null}

      <Section title="Leave this phone">
        <Button kind="quiet" title="Sign out and keep my data here" disabled={busy} onPress={() => void run(() => account.signOut({ removeData: false }))} />
        <Button kind="text" title="Sign out and remove my data" disabled={busy} onPress={() => void run(async () => {
          if (await confirm('Remove your data from this phone?', 'Your training stays in your account. Practice videos and routes are only on this phone, so they are deleted for good.', 'Remove')) return account.signOut({ removeData: true });
        })} />
      </Section>
      <Section title="Delete account">
        <Text tone="soft">This deletes your account and all training in it, here and on our server. It can’t be undone.</Text>
        <Button kind="danger" title="Delete my account" disabled={busy} onPress={() => void run(async () => {
          if (await confirm('Delete your account?', 'Everything in your account and on this phone is deleted for good: profile, Body Checks, training, own exercises, notes, videos, routes, and what you shared, commented and followed.', 'Delete account')) return account.deleteAccount();
        })} />
      </Section>
    </Screen>
  );
}
