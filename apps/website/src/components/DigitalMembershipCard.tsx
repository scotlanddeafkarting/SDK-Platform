import Image from 'next/image';
import type { CurrentUser } from '@/lib/auth/session';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';

export function DigitalMembershipCard({user,compact=false}:{user:CurrentUser;compact?:boolean}){
 const valid=user.membershipStatus==='active';
 return <div className={'sdk-digital-card-wrap'+(compact?' sdk-digital-compact':'')}>
 <article className="sdk-digital-card" aria-label="Digital membership card">
 <div className="sdk-digital-saltire" aria-hidden="true"/>
 <div className="sdk-digital-tartan tartan" aria-hidden="true"/>
 <div className="sdk-digital-speed" aria-hidden="true"/>
 <header className="sdk-digital-heading"><div className="sdk-digital-brand"><Image src="/brand/sdk-logo-secondary.png" width={100} height={72} alt="SDK" unoptimized/><span>Scotland<br/>Deaf<br/>Karting</span></div><div className="sdk-digital-title">Membership Card</div></header>
 <div className="sdk-digital-identity"><Image src={user.profilePhoto || user.avatar} unoptimized width={180} height={200} alt="SDK member profile picture" className="sdk-digital-photo"/><div className="sdk-digital-info"><h2>{user.displayName}</h2><div className="sdk-digital-line"/><p className="sdk-digital-id">{user.sdkMemberId}</p><div className="sdk-digital-status"><span>Status</span><strong className={valid?'sdk-digital-active':''}>{MEMBERSHIP_STATUS_LABELS[user.membershipStatus]}</strong></div></div></div>
 <div className="sdk-digital-motto">Drive <b>•</b> Communicate <b>•</b> Belong.</div>
 </article>
 {!valid&&<p className="sdk-digital-invalid">Not valid — membership is not active.</p>}
 </div>;
}
