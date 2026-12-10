'use client';
import { useActionState } from 'react';
import { login } from '../actions';

export default function Login() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="search" style={{ maxWidth: 360, margin: '40px auto' }}>
      <h1>Admin login</h1>
      <input type="password" name="password" placeholder="Password" required autoFocus />
      {state?.error && <p style={{ color: '#a3261b' }}>{state.error}</p>}
      <button disabled={pending}>Log in</button>
    </form>
  );
}
