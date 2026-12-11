import { Fragment } from "react";

const arch = [20, 55, 96, 144, 199, 258, 322] as const;
const crownWidths = [25, 23, 29, 33, 36, 46, 48] as const;
const rootLengths = [58, 54, 72, 62, 65, 74, 65] as const;

function location(upper: boolean, side: -1 | 1, index: number) {
  const distance = arch[index];
  return {
    x: 600 + distance * side,
    y: upper ? 232 - distance * distance / 3100 : 250 + distance * distance / 2350,
    angle: side * index * (upper ? -1.9 : 2.4),
  };
}

export const toothSites = {
  implant: location(false, 1, 5), // FDI 36: viewer's right, lower arch.
  crown: location(true, -1, 5), // FDI 16: viewer's left, upper arch.
};

const upperRidge = "M138 197C191 164 221 139 284 143C344 144 380 163 426 171C504 184 550 179 600 163C650 179 696 184 774 171C820 163 856 144 916 143C979 139 1009 164 1062 197L986 221C879 194 795 209 718 219C656 225 638 215 600 216C562 215 544 225 482 219C405 209 321 194 214 221Z";
const lowerRidge = "M139 126C146 196 180 273 221 306C300 365 390 379 468 388C524 397 566 394 600 399C634 394 676 397 732 388C810 379 900 365 979 306C1020 273 1054 196 1061 126L1017 139C1003 209 975 253 931 277C842 318 778 297 713 275C676 256 638 257 600 258C562 257 524 256 487 275C422 297 358 318 269 277C225 253 197 209 183 139Z";
const sinus = "M227 102C264 69 324 61 380 75C421 85 455 101 481 125C496 136 488 149 473 155C433 171 385 156 345 151C290 145 250 164 225 144C213 135 215 114 227 102Z";

function Tooth({ index, id }: { index: number; id: string }) {
  const w = crownWidths[index] / 2;
  const root = rootLengths[index];
  const molar = index >= 4;
  const crown = `M${-w * .8} -20Q${-w * 1.03} -18 ${-w} -10Q${-w} -3 ${-w * .69} 0L${-w * .27} -1Q0 2 ${w * .32} -1L${w * .72} 0Q${w * 1.09} -4 ${w} -12Q${w * .96} -19 ${w * .72} -21Q0 -27 ${-w * .8} -20Z`;
  const roots = molar
    ? `M${-w * .78} -18C${-w * .73} -39 ${-w * .85} ${-root + 15} ${-w * .63} ${-root}Q${-w * .52} ${-root - 6} ${-w * .41} ${-root + 3}L${-w * .14} -33Q0 -41 ${w * .11} -33L${w * .42} ${-root + 5}Q${w * .59} ${-root - 5} ${w * .68} ${-root + 6}C${w * .78} -53 ${w * .7} -33 ${w * .77} -18Z`
    : `M${-w * .73} -18C${-w * .56} -38 ${-w * .26} ${-root + 8} ${w * .06} ${-root}Q${w * .28} ${-root - 7} ${w * .41} ${-root + 8}C${w * .6} -50 ${w * .63} -34 ${w * .74} -18Z`;
  return (
    <g>
      <path d={roots} fill="none" stroke="#cbd7de" strokeOpacity=".16" strokeWidth="5" />
      <path d={roots} fill={`url(#${id}-roots)`} stroke="#c6d4dd" strokeOpacity=".54" strokeWidth="1.3" />
      <path d={molar
        ? `M-6 -15Q-7 -30 ${-w * .54} ${-root + 5}M6 -15Q7 -30 ${w * .55} ${-root + 7}`
        : `M0 -16Q${w * .12} -31 ${w * .18} ${-root + 4}`}
        fill="none" stroke="#465b6d" strokeOpacity=".85" strokeWidth="2.1" strokeLinecap="round" />
      <path d={crown} fill={`url(#${id}-enamel)`} stroke="#d9e4e9" strokeOpacity=".8" strokeWidth="1.2" />
      <path d={`M${-w * .69} -8Q0 -12 ${w * .67} -7`} stroke="#f0f6f8" strokeWidth="1.2" opacity=".38" fill="none" />
    </g>
  );
}

export function ShowcaseRadiograph({ id }: { id: string }) {
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-film`} cx=".5" cy=".53" r=".64"><stop stopColor="#3d5567" /><stop offset=".68" stopColor="#233746" /><stop offset="1" stopColor="#0b1520" /></radialGradient>
        <linearGradient id={`${id}-bone`} x2="0" y2="1"><stop stopColor="#778f9e" /><stop offset=".39" stopColor="#4c6579" /><stop offset=".82" stopColor="#758d9d" /><stop offset="1" stopColor="#b4c3ca" /></linearGradient>
        <linearGradient id={`${id}-roots`} x2=".28" y2="1"><stop stopColor="#7d94a4" /><stop offset=".56" stopColor="#b4c5ce" /><stop offset="1" stopColor="#768f9f" /></linearGradient>
        <linearGradient id={`${id}-enamel`} x2="0" y2="1"><stop stopColor="#94aab7" /><stop offset=".58" stopColor="#d7e2e8" /><stop offset="1" stopColor="#f0f6f7" /></linearGradient>
        <radialGradient id={`${id}-sinus`}><stop stopColor="#142332" /><stop offset=".8" stopColor="#263c4e" /><stop offset="1" stopColor="#536979" /></radialGradient>
        <linearGradient id={`${id}-metal`}><stop stopColor="#557784" /><stop offset=".24" stopColor="#a5c4cb" /><stop offset=".52" stopColor="#f1fbfc" /><stop offset=".78" stopColor="#92b2be" /><stop offset="1" stopColor="#486977" /></linearGradient>
        <linearGradient id={`${id}-ceramic`} x2=".25" y2="1"><stop stopColor="#a3c1cf" /><stop offset=".48" stopColor="#e0f0ef" /><stop offset="1" stopColor="#f8fff9" /></linearGradient>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".23 .33" numOctaves="3" seed="21" /><feColorMatrix type="saturate" values="0" /></filter>
        <pattern id={`${id}-trabeculae`} width="89" height="47" patternUnits="userSpaceOnUse">
          <path d="M-5 34Q10 21 25 26T53 19M14 5Q23 20 37 16T59 2M35 48Q40 29 58 31L77 25 89 35M69 3Q69 12 81 17L94 12M9 43L22 32M61 45L70 38 87 42" fill="none" stroke="#c7d7df" strokeWidth="1.25" opacity=".25" />
          <path d="M5 10L16 13M34 36L44 38M51 23L55 26M74 35L78 39" stroke="#0b1f32" strokeWidth="2" opacity=".42" />
        </pattern>
      </defs>

      <path d="M0 0h1200v480H0z" fill={`url(#${id}-film)`} />
      {([-1, 1] as const).map((side) => (
        <g key={side} transform={side === 1 ? "translate(1200 0) scale(-1 1)" : undefined}>
          <path d="M33 117C107 72 161 61 225 65C302 29 393 35 467 77L514 126 479 149C375 100 301 123 214 139L120 203 31 229Z" fill="#78909e" opacity=".3" />
          <path d="M125 84C123 46 165 48 181 77C202 107 178 144 171 182L147 244 116 200Z" fill={`url(#${id}-bone)`} opacity=".67" stroke="#8da8b7" strokeWidth="2.5" />
          <path d="M168 113C218 66 287 50 383 64" stroke="#adc0ca" strokeWidth="3" opacity=".34" fill="none" />
          <path d={sinus} fill={`url(#${id}-sinus)`} stroke="#a6bdc8" strokeOpacity=".55" strokeWidth="3" />
          <path d="M229 148C280 130 314 140 345 145S439 172 478 148" fill="none" stroke="#dce7ed" strokeWidth="2.6" opacity=".40" />
          <path d="M499 105Q524 79 564 78L583 133 565 164 529 159 518 133Z" fill="#566e80" opacity=".42" />
        </g>
      ))}
      <path d="M595 56Q580 117 557 151L586 178H614L643 151Q620 117 605 56L600 145Z" fill="#1c2d3d" stroke="#8199a7" strokeOpacity=".55" strokeWidth="2" />
      <path d="M586 128L600 171 614 128M572 158Q600 165 628 158" stroke="#bacbd4" strokeWidth="2" opacity=".62" fill="none" />
      <path d={upperRidge} fill={`url(#${id}-bone)`} opacity=".67" stroke="#b0c3ce" strokeWidth="2.4" strokeOpacity=".42" />
      <path d={upperRidge} fill={`url(#${id}-trabeculae)`} />
      <path d={lowerRidge} fill={`url(#${id}-bone)`} stroke="#a9c0cb" strokeWidth="2.8" strokeOpacity=".58" />
      <path d={lowerRidge} fill={`url(#${id}-trabeculae)`} />
      <path d="M184 214C195 280 244 333 338 355C430 377 535 383 600 385C665 383 770 377 862 355C956 333 1005 280 1016 214" fill="none" stroke="#c3d2d9" strokeWidth="2" opacity=".47" />
      <path d="M243 284Q338 349 414 332M957 284Q862 349 786 332" fill="none" stroke="#293f51" strokeWidth="8" strokeLinecap="round" opacity=".6" />
      <path d="M248 281Q340 343 410 329M952 281Q860 343 790 329" fill="none" stroke="#9eb5c2" strokeWidth="1.6" opacity=".58" />
      <path d="M427 223Q534 237 600 225Q666 237 773 223L757 248Q666 258 600 244Q534 258 443 248Z" fill="#142536" opacity=".62" />
      <rect width="1200" height="480" filter={`url(#${id}-grain)`} opacity=".13" style={{ mixBlendMode: "soft-light" }} />

      {[true, false].map((upper) => (
        <Fragment key={String(upper)}>
          {([-1, 1] as const).map((side) => arch.map((distance, index) => {
            if (index === 5 && ((upper && side === -1) || (!upper && side === 1))) return null;
            const { x, y, angle } = location(upper, side, index);
            return <g key={`${side}-${distance}`} transform={`translate(${x} ${y}) rotate(${angle}) scale(1 ${upper ? 1 : -1})`}><Tooth index={index} id={id} /></g>;
          }))}
        </Fragment>
      ))}

      <g transform={`translate(${toothSites.implant.x} ${toothSites.implant.y}) rotate(${toothSites.implant.angle})`}>
        <path d="M-23 20Q-14 23-9 28T7 30Q14 23 23 21L25 33Q10 44 0 43T-23 34Z" fill="#7591a1" opacity=".63" />
        <path d="M-22 29Q-11 28-5 34T8 35Q16 28 23 29" fill="none" stroke="#cbdbe1" opacity=".62" strokeWidth="2" />
      </g>
      <g transform={`translate(${toothSites.crown.x} ${toothSites.crown.y}) rotate(${toothSites.crown.angle})`}>
        <path d="M-12-18L-10-30-13-58Q-15-65-11-68Q-6-70-3-53L0-40 6-57Q8-65 13-65Q16-65 15-59L11-29 14-15-10-14Z" fill={`url(#${id}-roots)`} opacity=".76" stroke="#c6d7df" strokeOpacity=".45" />
        <path d="M-10-15Q0-13 13-15" fill="none" stroke="#cddce4" opacity=".64" strokeWidth="1.5" />
      </g>
    </g>
  );
}

const implantBody = "M-13 23H13L11 46 8 68 5 80Q0 85-5 80L-8 68-11 46Z";
const abutment = "M-8 5H8L10 17 14 19V25H-14V19L-10 17Z";
const crownBody = "M-21-24Q-15-28-9-26L-3-24Q2-27 8-27L15-24Q22-25 24-19L23-9Q22-3 18-1L10-3Q4 1-2-2L-9-1Q-13-4-19-2Q-23-5-23-12Z";

export function DentalPieceArtwork({ id, kind, guide = false }: { id: string; kind: keyof typeof toothSites; guide?: boolean }) {
  if (guide) {
    return (
      <g fill="#78BE9F" fillOpacity=".11" stroke="#a7decf" strokeWidth="1.9" strokeDasharray="4 3">
        {kind === "implant" ? <><path d={implantBody} /><path d={abutment} /></> : <path d={crownBody} />}
        <path d={kind === "implant" ? "M0 1V86" : "M0-32V5"} strokeOpacity=".52" />
      </g>
    );
  }
  if (kind === "crown") {
    return (
      <g>
        <path d={crownBody} fill={`url(#${id}-ceramic)`} fillOpacity=".94" stroke="#effffb" strokeWidth="1.3" />
        <path d="M-21-16Q-14-21-8-17T2-17Q8-22 16-19L22-16M-18-5Q-9-10-2-6T11-7L20-6" stroke="#8fb3bd" strokeWidth="1.2" fill="none" opacity=".74" />
        <path d="M-17-22Q-10-24-4-21M5-23Q11-25 16-22" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity=".72" fill="none" />
      </g>
    );
  }
  return (
    <g>
      <path d={implantBody} fill={`url(#${id}-metal)`} stroke="#d0e8eb" strokeWidth="1.3" />
      {[30, 36, 42, 48, 54, 60, 66, 72].map((y) => {
        const width = 13 - (y - 24) * .135;
        const thread = `M${-width - 1} ${y + 1}Q0 ${y + 1} ${width + 1} ${y - 2}`;
        return <g key={y} fill="none"><path d={thread} stroke="#537689" strokeWidth="2.5" /><path d={thread} transform="translate(0 -1.35)" stroke="#d7edf0" strokeWidth="1" /></g>;
      })}
      <path d={abutment} fill={`url(#${id}-metal)`} stroke="#daedf1" strokeWidth="1.15" />
      <path d="M-11 21H11M-6 9H6M-3 76L-1 80" stroke="#4c6e7d" strokeWidth="1.4" fill="none" />
    </g>
  );
}
