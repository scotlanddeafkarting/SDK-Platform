import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, Lock, ArrowRight, IdCard, TrendingUp, CalendarDays, ShieldCheck } from 'lucide-react';
import { getCurrentUserSafe } from '@/lib/auth/safe-user';
import { SaltireHero } from '@/components/SaltireHero';
import { DiscordIcon } from '@/components/icons';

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
 return <section className="sdk-signin relative isolate overflow-hidden">
 <SaltireHero/><div className="sdk-signin-shade" aria-hidden="true"/><span className="sdk-signin-corner tartan" aria-hidden="true"/><span className="sdk-signin-corner sdk-signin-corner-end tartan" aria-hidden="true"/>
 <div className="sdk-signin-grid">
 <div className="sdk-signin-intro">
 <Image src="/brand/sdk-logo-primary-transparent.png" alt="Scotland Deaf Karting" width={1200} height={384} className="sdk-signin-logo" unoptimized/>
 <p className="sdk-signin-eyebrow">Your SDK racing community</p>
 <h1 className="font-display">YOUR RACING.<br/>YOUR <span>SDK.</span></h1>
 <div className="sdk-signin-line"/>
 <p className="sdk-signin-description">One account. Your membership, racing journey and community, all in one place.</p>
 <div className="sdk-signin-features">{[{icon:IdCard,title:'Digital membership',description:'Your profile and membership card'},{icon:TrendingUp,title:'Personal performance',description:'Race statistics and practice progress'},{icon:CalendarDays,title:'Events & championships',description:'Fixtures, teams and race registration'}].map(({icon:Icon,title,description})=><div key={title}><Icon aria-hidden="true"/><div><strong>{title}</strong><p>{description}</p></div></div>)}</div>
 <p className="sdk-signin-motto">Drive <b>•</b> Communicate <b>•</b> Belong.</p>
 </div>
 <div className="sdk-signin-panel">
 <div className="sdk-signin-panel-top"><ShieldCheck size={18} aria-hidden="true"/> Secure account access</div>
 <div className="sdk-signin-panel-body">
 <Image src="/brand/sdk-logo-secondary.png" alt="SDK" width={100} height={72} className="sdk-signin-secondary" unoptimized/>
 <h2 className="font-display">SIGN IN TO <span>SDK</span></h2>
 <p className="sdk-signin-muted">Access your member or authorised staff portal using Discord.</p>
 {message&&<p role="alert" className="sdk-signin-error"><AlertTriangle size={18} aria-hidden="true"/>{message}</p>}
 <a href="/api/auth/discord" className="sdk-signin-discord"><DiscordIcon/> Sign in with Discord <ArrowRight size={17} aria-hidden="true"/></a>
 <div className="sdk-signin-privacy"><Lock size={19} aria-hidden="true"/><div><strong>Your privacy matters</strong><p>SDK only receives your Discord ID, username, avatar and whether you are in the SDK server. Not your email or messages. Signing in does not make you an SDK member.</p><Link href="/legal/privacy">Privacy Policy</Link></div></div>
 <div className="sdk-signin-join"><strong>Not an SDK member yet?</strong><p>Find out how to become a member.</p><Link href="/membership">Membership information <ArrowRight size={15}/></Link></div>
 </div></div></div></section>;
}
