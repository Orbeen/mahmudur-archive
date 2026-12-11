import PasswordForm from './PasswordForm';

const ERRORS: Record<string, string> = {
  setup: 'Google login is not set up yet.',
  state: 'Login expired. Please try again.',
  google: 'Google sign-in failed. Please try again.',
  removed: 'This account does not have access.',
};

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <div className="search" style={{ maxWidth: 380, margin: '40px auto' }}>
      <h1>Team login</h1>
      {sp.pending && (
        <p className="badge pending" style={{ borderRadius: 6, padding: 10 }}>
          আপনার account তৈরি হয়েছে, অনুমোদনের অপেক্ষায়। Approve হলে আবার Google দিয়ে login করুন।
          <br />Your account is waiting for approval.
        </p>
      )}
      {sp.error && <p style={{ color: '#a3261b' }}>{ERRORS[sp.error] ?? 'Login failed.'}</p>}
      <a className="btn" href="/auth/google" style={{ textAlign: 'center' }}>Sign in / Sign up with Google</a>
      <details>
        <summary className="meta">Owner password login</summary>
        <PasswordForm />
      </details>
    </div>
  );
}
