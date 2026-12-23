import {memo} from 'react'

// Contour lines follow two summits, with a saddle for the ORD crossing.
function Terrain(){
  return <g fill="none" stroke="currentColor" strokeWidth=".85" color="var(--tree)" mask="url(#fadeMap)">
    {Array.from({length:55},(_,i)=>{
      const t=i/54, s=Number(Math.sin(t*Math.PI).toFixed(5)), y=i*6.2
      return <path key={i} opacity={i%5===0 ? .46 : .22}
        d={`M-70 ${275+y} C40 ${295+y} ${55+65*s} ${190+y} ${190+110*s} ${231+y}
        S${322+68*s} ${273+y+55*s} ${390+70*s} ${201+y}
        S${422+66*s} ${72+y+55*s} ${580+24*s} ${117+y+63*s}
        S702 ${210+y+25*s} 850 ${132+y}`}/>
    })}
    {Array.from({length:22},(_,i)=><path key={i} opacity=".21" d={`M-50 ${190+i*4} C180 ${220+i*5} 122 ${68+i*4} 267 ${120+i*4} S380 ${60+i*4} 460 ${54+i*4}`}/>)}
  </g>
}

function Campus(){
  return <g transform="translate(495 164)" stroke="currentColor" strokeWidth="1.2" fill="var(--rock)">
    {/* Stairs, colonnade and side wing */}
    {[4,3,2,1,0].map(n=><path key={n} transform={`translate(${-3*n} ${4*n})`} d="M-91 13 16 62 95 22V17L-12-32-91 7ZM-91 7 16 56 95 17M16 56V62"/>)}
    <path d="M-67 7V-49L-3-82 85-42V15L16 49Z" fill="var(--shade)"/>
    <path d="M16 49V-10L85-42V15Z"/>
    {Array.from({length:6},(_,i)=><g key={i} transform={`translate(${22+i*10.6} ${-5.25*i}) skewY(-26)`}>
      <path d="M0 7V-4Q3-11 6-4V7ZM0 33V18H6V33Z" fill="var(--accent)" strokeWidth=".75"/>
      <path d="M3 7V-5M3 19V33M-2 13H8"/>
    </g>)}
    <path d="M-80-58 0-98 94-52 94-44 9-3-80-46Z"/>
    <path d="M-81-58-29-67 46-104 94-52 10-11Z" fill="var(--shade)"/>
    {Array.from({length:13},(_,i)=><path key={i} d={`M${-29+6*i} ${-67-2.96*i}l45 52`} opacity=".6"/>)}
    <path d="M-79-58L-35-77 21-12V-4L-79-50Z" fill="var(--rock)"/>
    <path d="M-66-56L-34-69 7-22Z" fill="var(--shade)"/>
    <ellipse cx="-32" cy="-51" rx="6" ry="7" fill="var(--accent)"/>
    <path d="M-82-50 18-4V4L-82-42Z"/>
    {Array.from({length:6},(_,i)=><g key={i} transform={`translate(${-77+i*17.2} ${-40+i*7.94}) skewY(24)`}>
      <path d="M0 0H9V4H0ZM1 4H8L9 44H0ZM-1 44H10V49H-1Z"/>
      <path d="M3 5V43M6 5V43" opacity=".5"/>
    </g>)}
    <path d="M-90 6 16 54 93 16V22L16 61-90 13Z"/>
    <path d="M16 54V61M-35-77V-122"/>
    <path className="atlasFlag" d="M-34-121C-19-131-14-112 3-122L2-101C-13-91-21-110-34-100Z" stroke="var(--accent)" fill="var(--accent)"/>
  </g>
}

function Camp(){
  return <g transform="translate(140 317)" stroke="currentColor" strokeWidth="1.35" fill="var(--rock)">
    <path d="M-26-2-20-65 17 15 12-49-26-2ZM17 15 41 2 36-60 17 15M41 2 12-49M-21-30 15-13 39-25M-22-33 15-16 39-28" fill="none"/>
    <path d="M-34-74 14-52 47-68V-60L14-44-34-66ZM14-52V-44"/>
    <path d="M-24-73V-102L3-116 38-99V-70L11-57Z"/>
    <path d="M-19-96V-83L8-71V-84ZM15-84V-71L34-81V-93Z" fill="var(--accent)"/>
    <path d="M-11-93V-79M-2-89V-75M24-88V-75M11-57V-87"/>
    <path d="M-33-105 0-126 46-101 46-97 12-81-33-101Z"/>
    <path d="M-33-105 12-85 46-101 6-126Z" fill="var(--shade)"/>
    <path d="M6-126V-161M-34-67V-82L14-60 47-76V-60M14-60V-44M-16-73V-59M0-66V-51M31-68V-53" fill="none"/>
    <path d="M6-159Q14-165 22-159T39-159V-143Q29-137 22-143T6-143Z" fill="var(--accent)" stroke="var(--accent)"/>
    <g transform="translate(68 4)">
      <path d="M-35 14-9-36 27-54 54-9 18 11Z"/>
      <path d="M-35 14-9-36 18 11Z" fill="var(--shade)"/>
      <path d="M-23 13-9-30 3 12Z"/>
      <path d="M-9-36 18 11M2-41 30 5M15-48 42-2" fill="none"/>
    </g>
  </g>
}

function Atlas({ord}:{ord?:string}){
  return <svg viewBox="0 0 720 540" className="atlas" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
    <defs>
      <radialGradient id="ridge"><stop offset=".45" stopColor="white"/><stop offset="1" stopColor="black"/></radialGradient>
      <mask id="fadeMap"><ellipse cx="388" cy="286" rx="399" ry="271" fill="url(#ridge)"/></mask>
      <g id="fir" color="var(--tree)" strokeWidth="1.05" stroke="currentColor" fill="var(--rock)">
        <path d="M0 1V-10M-15-8 0-39 15-8 0-2ZM-12-20 0-47 12-20 0-15ZM-8-30 0-55 8-30 0-26Z"/>
        <path d="M0-54V-26M0-15V-26M0-2V-15" opacity=".65"/>
      </g>
      <path id="trail" d="M143 350C139 395 264 367 292 400S405 432 402 390 295 332 342 291 466 321 472 253"/>
    </defs>
    <Terrain/>
    {[[85,287,.8],[64,315,.58],[103,335,1.06],[198,275,.77],[226,285,1.16],[260,312,.66],[260,431,.68],[280,450,1],[295,447,.6],[382,188,.62],[405,192,1.15],[429,181,.7],[584,160,.62],[602,177,1.15],[628,203,.72],[586,231,.86],[567,244,.55],[536,333,1],[556,337,.65],[592,359,.8]].map(([x,y,s])=><use href="#fir" key={y} transform={`translate(${x} ${y}) scale(${s})`}/>)}
    <Camp/><Campus/>
    <g stroke="var(--accent)" fill="none">
      <use href="#trail" strokeWidth="8" stroke="var(--rock)"/>
      <use href="#trail" strokeWidth="2.6" strokeDasharray="6 7" className="atlasTrail"/>
      {[[143,350],[342,291],[472,253]].map(([x,y])=><g key={x} transform={`translate(${x} ${y})`}>
        <ellipse rx="16" ry="8" fill="var(--rock)"/>
        <ellipse rx="8" ry="4.5" fill="var(--accent)"/>
      </g>)}
      <path d="M342 290V200L296 154" strokeDasharray="2 4"/>
      <circle cx="296" cy="154" r="3" fill="var(--accent)"/>
    </g>
    <g fill="var(--accent)" fontSize="16" fontWeight="500">
      <text x="296" y="140" textAnchor="middle">{ord ? "ORD · "+ord : "ORD"}</text>
      <text x="122" y="399" textAnchor="middle">NS</text>
      <text x="507" y="262">University</text>
    </g>
  </svg>
}
export default memo(Atlas)
