'use client';
import { useActionState } from 'react';
import { login } from '../actions';

export default function PasswordForm() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} style={{ display: 'grid', gap: 8 }}>
      <input type="password" name="password" placeholder="Owner password" required />
      {state?.error && <p style={{ color: '#a3261b' }}>{state.error}</p>}
      <button className="secondary" disabled={pending}>Log in with password</button>
    </form>
  );
}
