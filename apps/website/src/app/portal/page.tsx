import { DigitalMembershipCard } from '@/components/DigitalMembershipCard';
import Link from 'next/link';
import Image from 'next/image';
import { AlertTriangle, CalendarDays, Flag, Trophy, UserRound, IdCard, TrendingUp, Users, ShieldCheck, Megaphone, Timer, Medal, ArrowRight, LockKeyhole } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { portalAnnouncements, shownAt } from '@/lib/announcements';
import { hasMemberAccess, isDeveloperPreview } from '@/lib/member-access';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { StatusBadge } from '@/components/dashboard';
import { MemberPerformance } from '@/components/MemberPerformance';
import { listPractice, comparablePractice } from '@/lib/practice';
import { SaltireHero } from '@/components/SaltireHero';

function Panel({title,icon:Icon,href,children,className=''}:{title:string;icon:LucideIcon;href?:string;children:React.ReactNode;className?:string}){
 return <section className={'sdk-member-panel '+className}><header><Icon aria-hidden="true"/><h2>{title}</h2>{href&&<Link href={href} aria-label={'View '+title}>View <ArrowRight size={13}/></Link>}</header><div className="sdk-member-panel-body">{children}</div></section>;
}
export default async function PortalHome({searchParams}:{searchParams:Promise<{denied?:string}>}){
 const user=await requireUser(); const {denied}=await searchParams;
 let anns: Awaited<ReturnType<typeof portalAnnouncements>> = [];
 try { await connectDb(); anns = await portalAnnouncements(user, 3); } catch { /* optional */ }
 const active=hasMemberAccess(user);
 const practice=active?await listPractice(user.accountId):[];
 const latestPractice=practice.at(-1);
 const comparable=comparablePractice(practice,latestPractice);
 const status=MEMBERSHIP_STATUS_LABELS[user.membershipStatus];
 return <div className="sdk-member-overview">
 <section className="sdk-member-welcome relative isolate overflow-hidden"><SaltireHero/><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/><span className="sdk-tartan-corner" aria-hidden="true"/><div className="relative z-[2]"><p className="sdk-member-eyebrow">Scotland Deaf Karting / Member Portal</p><h1>Welcome back, <span>{user.displayName}</span></h1><p>Manage your membership, racing and SDK community activity.</p></div></section>
 {isDeveloperPreview(user)&&<p className="sdk-member-alert" role="status">Developer preview — member pages unlocked for local testing. Actual membership status is unchanged.</p>}
 {denied&&<p role="alert" className="sdk-member-alert"><AlertTriangle size={18}/>You do not have permission to open that page.</p>}
 {!active?<Panel title="Membership access restricted" icon={LockKeyhole}><p>Your Discord account is linked, but full member access requires active SDK membership.</p><p className="mt-3"><StatusBadge status={status}/></p><Link className="sdk-member-button mt-4" href="/portal/membership">Membership application <ArrowRight size={16}/></Link></Panel>:<>
 <div className="sdk-member-top-grid">
 <Panel title="My Profile" icon={UserRound} href="/portal/profile"><div className="sdk-member-profile"><Image src={user.profilePhoto || user.avatar} unoptimized alt="Your SDK profile picture" width={90} height={90}/><div><h3>{user.displayName}</h3><p className="sdk-member-muted">@{user.username}</p><StatusBadge status={status}/></div></div><dl className="sdk-member-details"><div><dt>Member number</dt><dd>{user.sdkMemberId}</dd></div><div><dt>Discord server</dt><dd>Linked</dd></div><div><dt>Team</dt><dd>Not available yet</dd></div></dl></Panel>
 <Panel title="Digital Membership Card" icon={IdCard} href="/portal/card"><DigitalMembershipCard user={user} compact/></Panel>
 <Panel title="Performance Improvement" icon={TrendingUp} href="/portal/statistics">{latestPractice&&<p className="sdk-member-muted">{latestPractice.circuit} · {latestPractice.layout} · {latestPractice.kart} · {latestPractice.conditions} · Self-reported</p>}<MemberPerformance laps={comparable.map((r,i)=>({label:"S"+(i+1),seconds:r.seconds}))}/><Link href="/portal/statistics" className="sdk-member-button mt-2">Add practice lap <ArrowRight size={14}/></Link></Panel>
 </div>
 <div className="sdk-member-kpis">{[{label:'Race entries',icon:Flag},{label:'Best finish',icon:Medal},{label:'Season points',icon:Trophy},{label:'Wins',icon:Trophy},{label:'Best lap',icon:Timer}].map(({label,icon:Icon})=><div key={label}><Icon aria-hidden="true"/><span>{label}<strong>—</strong><small>Awaiting results</small></span></div>)}</div>
 <div className="sdk-member-mid-grid">
 <Panel title="My Team" icon={Users} href="/portal/team"><p className="sdk-member-muted">Team details and teammates will appear when team records are connected.</p></Panel>
 <Panel title="Championships" icon={Trophy} href="/portal/championship">{['Individual Points League','Team Tag League','Duo Championship','Quad Championship'].map(n=><div className="sdk-member-list-row" key={n}><span>{n}</span><small>Awaiting standings</small></div>)}</Panel>
 <Panel title="Upcoming Events & Bookings" icon={CalendarDays} href="/portal/events"><p className="sdk-member-muted">No confirmed booking information available.</p><Link href="/portal/registration" className="sdk-member-button mt-4">Race registration <ArrowRight size={14}/></Link></Panel>
 </div>
 <div className="sdk-member-bottom-grid">
 <Panel title="Discipline / Status" icon={ShieldCheck} href="/portal/discipline"><p className="sdk-member-muted">Disciplinary records are not connected. Status cannot yet be confirmed.</p></Panel>
 <Panel title="Recent Results" icon={Flag} href="/portal/results"><p className="sdk-member-muted">Your verified race results will appear here when connected.</p></Panel>
 <Panel title="Announcements" icon={Megaphone} href="/portal/notifications">{anns.length ? anns.map((a) => <div className="sdk-member-list-row" key={String(a._id)}><span><strong>{a.title}</strong><small className="block opacity-70">{new Date(shownAt(a)).toLocaleDateString('en-GB', { timeZone: 'Europe/London' })}</small></span></div>) : <p className="sdk-member-muted">No announcements yet.</p>}</Panel>
 </div></>}
 </div>;
}
