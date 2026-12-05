import { TrendingUp } from 'lucide-react';

export function MemberPerformance({ laps = [] }: { laps?: {label:string; seconds:number}[] }) {
 const valid = laps.filter(l=>Number.isFinite(l.seconds)&&l.seconds>0);
 const baseline = valid[0]?.seconds ?? 0;
 const values = valid.map(l=>({label:l.label,value:baseline-l.seconds}));
 const lo=Math.min(0,...values.map(v=>v.value)), hi=Math.max(.1,...values.map(v=>v.value));
 const x=(i:number)=>48+i*280/Math.max(1,values.length-1);
 const y=(v:number)=>130-(v-lo)/(hi-lo)*108;
 return <figure className="sdk-member-performance">
 <p className="sdk-member-muted">Seconds gained against your first comparable lap time. Higher is better.</p>
 <svg viewBox="0 0 350 165" role="img" aria-label={values.length>1?'Lap-time improvement in seconds: '+values.map(v=>v.label+' '+v.value.toFixed(3)).join(', '):'No comparable lap times available yet'}>
 <defs><linearGradient id="member-progress-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#00b9ff" stopOpacity=".32"/><stop offset="1" stopColor="#0070bd" stopOpacity="0"/></linearGradient></defs>
 {[0,1,2,3,4].map(i=><g key={i}><line x1="48" y1={22+i*27} x2="328" y2={22+i*27} stroke="#254662" strokeDasharray="3 4"/><text x="40" y={26+i*27} textAnchor="end" fill="#a5bdd6" fontSize="10">{values.length>1?(hi-(hi-lo)*i/4).toFixed(2):''}</text></g>)}
 <path d="M48 22V130H328" fill="none" stroke="#5481a5"/>
 {values.length>1?<><polygon points={values.map((v,i)=>x(i)+','+y(v.value)).join(' ')+' 328,130 48,130'} fill="url(#member-progress-fill)"/><polyline points={values.map((v,i)=>x(i)+','+y(v.value)).join(' ')} fill="none" stroke="#38d5ff" strokeWidth="3" strokeLinejoin="round"/>{values.map((v,i)=><g key={i}><circle cx={x(i)} cy={y(v.value)} r="3.5" fill="#b8f5ff"><title>{v.label}: {v.value.toFixed(3)} seconds gained</title></circle>{(i===0||i===values.length-1||values.length<=5)&&<text x={x(i)} y="147" textAnchor="middle" fontSize="10" fill="#a5bdd6">{v.label}</text>}</g>)}</>:<><path d="M65 112 L142 88 L220 56 L310 30" fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 6" opacity=".45"/><text x="188" y="79" textAnchor="middle" fill="#e0efff" fontSize="12">Illustrative direction</text><text x="188" y="96" textAnchor="middle" fill="#a5bdd6" fontSize="10">Not race data</text></>}
 </svg>
 <figcaption className="sdk-member-muted flex items-center gap-2"><TrendingUp size={15}/>{values.length>1?'Latest gain: '+(values[values.length-1]?.value ?? 0).toFixed(3)+' s':'Awaiting comparable results from the same circuit and configuration.'}</figcaption></figure>;
}
