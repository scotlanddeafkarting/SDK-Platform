import Image from 'next/image';
import { redirect } from 'next/navigation';
import { AlertTriangle, Lock } from 'lucide-react';
import { getCurrentUserSafe } from '@/lib/auth/safe-user';

export const metadata = { title: 'Sign In' };

const ERRORS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled on Discord. Please try again.',
  invalid_request: 'The sign-in link expired or was not valid. Please try again.',
  not_in_server: 'Your Discord account is not in the SDK Discord server. Join the server first, then sign in.',
  account_locked: 'This SDK account is locked. Please contact SDK.',
  discord_error: 'Discord or the database did not respond. Please try again in a moment.',
  not_configured: 'The website is not set up yet: .env.local settings are missing. See the README.',
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getCurrentUserSafe();
  if (user) redirect(user.isStaff ? '/staff' : '/portal');
  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? 'Sign-in failed. Please try again.') : null;

  return (
    <section className="flex min-h-[70vh] items-center justify-center bg-mist px-4 py-16">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-200">
        <div className="tartan h-2" aria-hidden="true" />
        <div className="p-8 text-center">
          <Image src="/brand/sdk-logo-primary.png" alt="Scotland Deaf Karting" width={1200} height={384} className="mx-auto h-auto w-64" />
          <h1 className="font-display mt-6 text-2xl font-extrabold uppercase">Member Portal</h1>
          <p className="mt-2 text-slate-600">Sign in with your Discord account.</p>
          {message && (
            <p role="alert" className="mt-6 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-left text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{message}
            </p>
          )}
          <a href="/api/auth/discord" className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-[#5865F2] px-6 py-3 font-bold text-white hover:bg-[#4752c4]">
            Sign in with Discord
          </a>
          <p className="mt-6 flex items-start gap-2 text-left text-xs text-slate-500">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            SDK only receives your Discord ID, username, avatar and whether you are in the SDK server. Not your email or messages. Signing in does not make you an SDK member.
          </p>
        </div>
      </div>
    </section>
  );
}
