export function StatsChequer({className=''}:{className?:string}) {
  const tiles = [[0,0],[2,0],[4,0],[1,1],[3,1],[2,2],[4,2],[3,3]];
  return <svg viewBox="0 -10 445 220" className={className} aria-hidden="true">
    <g transform="translate(120 0) skewX(-35)">
      {tiles.map(([c,r])=><rect key={c+'-'+r} x={c!*62} y={r!*46} width="58" height="42" fill="rgba(40,110,255,0.10)" stroke="rgba(110,170,255,0.7)" strokeWidth="1.5" style={{filter:'drop-shadow(0 0 2px #6eaaff)'}}/>)}
    </g>
  </svg>;
}
