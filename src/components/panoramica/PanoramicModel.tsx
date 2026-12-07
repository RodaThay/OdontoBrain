const dentition = [
  { x: 18, width: 26, length: 75 },
  { x: 47, width: 26, length: 74 },
  { x: 78, width: 30, length: 86 },
  { x: 112, width: 32, length: 78 },
  { x: 150, width: 35, length: 76 },
  { x: 194, width: 42, length: 72 },
  { x: 245, width: 46, length: 68 },
  { x: 301, width: 47, length: 64 },
];

const lowerJaw = "M124 75C113 124 123 207 153 277 199 381 341 440 600 449 859 440 1001 381 1047 277 1077 207 1087 124 1076 75L1049 88C1061 186 1020 282 944 327 873 369 745 406 600 410 455 406 327 369 256 327 180 282 139 186 151 88Z";

function Teeth({ upper, side }: { upper: boolean; side: -1 | 1 }) {
  return dentition.map(({ x, width, length }, index) => {
    const centerX = 600 + side * x;
    const y = upper ? 237 - x * x / 4800 : 253 + x * x / 3700;
    const angle = side * index * (upper ? 2.1 : 3.2);
    const root = length * -0.68;
    const half = width / 2;
    const molar = index >= 4;
    const crown = `M${-half} -3Q${-half * 1.08} -17 ${-half * 0.68} -23L${half * 0.68} -23Q${half * 1.08} -17 ${half} -3L${half * 0.7} 3Q0 7 ${-half * 0.7} 3Z`;
    const roots = molar
      ? `M${-half * 0.72} -19Q${-half * 0.66} ${root * 0.66} ${-half * 0.55} ${root}Q${-half * 0.29} ${root - 5} ${-half * 0.17} ${root + 3}L0 -30 ${half * 0.16} ${root + 3}Q${half * 0.34} ${root - 5} ${half * 0.52} ${root}Q${half * 0.72} ${root * 0.68} ${half * 0.73} -19Z`
      : `M${-half * 0.69} -18Q${-half * 0.62} ${root + 12} -2 ${root}Q1 ${root - 5} 5 ${root + 1}Q${half * 0.65} ${root + 13} ${half * 0.69} -18Z`;
    return (
      <g key={x} transform={`translate(${centerX} ${y}) rotate(${angle}) scale(1 ${upper ? 1 : -1})`}>
        <path d={roots} fill="url(#model-root)" stroke="#838b8f" strokeOpacity=".55" />
        <path d={crown} fill="url(#model-enamel)" stroke="#c2cbce" strokeOpacity=".66" />
        <path d={molar ? `M-5 -16Q-10 -32 -10 ${root + 5}M5 -16Q10 -32 10 ${root + 5}` : `M0 -14Q1 -29 2 ${root + 7}`} stroke="#424a4f" strokeOpacity=".78" strokeWidth="1.5" fill="none" />
      </g>
    );
  });
}

export function PanoramicModel() {
  return (
    <g aria-label="Radiografia panorâmica ilustrativa">
      <defs>
        <radialGradient id="model-background">
          <stop offset="0" stopColor="#4c5256" />
          <stop offset="1" stopColor="#14171a" />
        </radialGradient>
        <linearGradient id="model-enamel" x2="0" y2="1">
          <stop stopColor="#a2aaae" />
          <stop offset="1" stopColor="#e5ebed" />
        </linearGradient>
        <linearGradient id="model-root" x2="0" y2="1">
          <stop stopColor="#657074" />
          <stop offset=".85" stopColor="#a8afb1" />
        </linearGradient>
        <linearGradient id="model-bone" x2="0" y2="1">
          <stop stopColor="#73797c" />
          <stop offset=".55" stopColor="#535b61" />
          <stop offset="1" stopColor="#a1a6a8" />
        </linearGradient>
        <radialGradient id="model-sinus">
          <stop stopColor="#16191c" />
          <stop offset="1" stopColor="#343b3e" />
        </radialGradient>
        <filter id="model-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="3" stitchTiles="stitch" seed="17" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
      <path d="M0 0h1200v480H0z" fill="url(#model-background)" />
      <path d="M0 209Q157 126 270 86 432 23 600 87 768 23 930 86 1043 126 1200 209L1200 296Q1024 264 932 208 754 136 600 168 446 136 268 208 176 264 0 296Z" fill="#687074" opacity=".57" />
      <path d="M229 104C289 51 402 48 485 89 515 104 516 138 466 155 393 181 346 173 299 163 259 154 216 133 229 104ZM971 104C911 51 798 48 715 89 685 104 684 138 734 155 807 181 854 173 901 163 941 154 984 133 971 104Z" fill="url(#model-sinus)" stroke="#85898b" strokeOpacity=".5" strokeWidth="4" />
      <path d="M583 41Q548 91 553 145L596 167 602 43 606 167 647 145Q650 93 616 41Z" fill="#262b2f" stroke="#a4a8aa" strokeOpacity=".35" strokeWidth="3" />
      <path d={lowerJaw} fill="url(#model-bone)" stroke="#adb3b5" strokeOpacity=".55" strokeWidth="4" />
      <path d="M167 225C205 343 369 422 600 426 831 422 995 343 1033 225" fill="none" stroke="#d5d9d9" strokeWidth="3" opacity=".36" />
      <path d="M240 286C324 361 414 370 466 386M960 286C876 361 786 370 734 386" fill="none" stroke="#32383b" strokeWidth="6" opacity=".56" />
      <path d="M274 197Q445 142 600 165 755 142 926 197M270 312Q429 387 600 356 771 387 930 312" fill="none" stroke="#a2a7a9" strokeWidth="9" opacity=".2" />
      <Teeth upper side={-1} /><Teeth upper side={1} />
      <Teeth upper={false} side={-1} /><Teeth upper={false} side={1} />
      <rect width="1200" height="480" filter="url(#model-grain)" opacity=".21" style={{ mixBlendMode: "soft-light" }} />
    </g>
  );
}
