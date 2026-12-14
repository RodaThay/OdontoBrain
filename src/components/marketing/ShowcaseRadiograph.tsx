const toothProfiles = {
  central: {
    crown: "M-13-24Q0-28 13-24L16-7Q16-2 12 0H-12Q-16-2-16-7Z",
    roots: [[0, -3, 77, 8]],
  },
  lowerCentral: {
    crown: "M-9-22Q0-25 9-22L11-5Q11-1 8 0H-8Q-11-1-11-5Z",
    roots: [[0, 1, 69, 6]],
  },
  lateral: {
    crown: "M-11-23Q0-27 11-23L13-8Q13-3 9-1Q0 2-9-1Q-13-3-13-8Z",
    roots: [[0, 4, 72, 7]],
  },
  canine: {
    crown: "M-11-27Q0-32 11-27L16-13Q14-7 5-3L0 1Q-7-4-15-11Z",
    roots: [[0, -5, 94, 10]],
  },
  premolar: {
    crown: "M-15-25Q0-31 15-25L20-12Q19-5 13-3L6-5Q3-5-2 0L-7-3Q-9-4-14-2Q-19-3-20-12Z",
    roots: [[0, 3, 79, 10]],
  },
  upperPremolar: {
    crown: "M-16-25Q0-30 16-25L21-11Q18-4 12-2L5-4Q1-4-3 0L-9-4Q-13-5-16-3Q-20-5-21-11Z",
    roots: [[-6, -10, 76, 6], [6, 11, 71, 6]],
  },
  molar: {
    crown: "M-20-27Q-10-31 0-29Q12-31 21-27Q28-23 28-13Q27-6 23-3L16-4Q12-1 7 0L1-3L-7-1L-13-4L-21-2Q-27-4-28-12Q-28-22-20-27Z",
    roots: [[-12, -21, 76, 9], [12, 20, 72, 9]],
  },
  upperMolar: {
    crown: "M-20-27Q-10-31 0-29Q12-31 21-27Q28-23 28-13Q27-6 23-3L16-4Q12-1 7 0L1-3L-7-1L-13-4L-21-2Q-27-4-28-12Q-28-22-20-27Z",
    roots: [[0, 1, 85, 7], [-12, -21, 74, 8], [12, 22, 72, 8]],
  },
} as const;

const upperProfiles = ["central", "lateral", "canine", "upperPremolar", "premolar", "upperMolar", "upperMolar"] as const;
const lowerProfiles = ["lowerCentral", "lateral", "canine", "premolar", "premolar", "molar", "molar"] as const;
const upperOffsets = [19, 55, 95, 140, 186, 241, 308] as const;
const lowerOffsets = [17, 51, 90, 133, 181, 235, 299] as const;

function toothPosition(upper: boolean, side: -1 | 1, index: number) {
  const offset = (upper ? upperOffsets : lowerOffsets)[index];
  const curve = (offset / 308) ** 2;
  return {
    x: 600 + side * offset,
    y: Math.round(upper ? 235 - 37 * curve : 251 - 30 * curve),
    angle: side * (upper ? -0.5 * index : 1.5 * index),
  };
}

const implantPosition = toothPosition(false, 1, 5);

export const toothSites = {
  implant: { ...implantPosition, y: implantPosition.y - 3 },
  crown: toothPosition(true, -1, 5),
};

type ToothPosition = ReturnType<typeof toothPosition>;

function Root({ id, neck, apex, length, width }: { id: string; neck: number; apex: number; length: number; width: number }) {
  const body = [
    `M${neck - width} -23`,
    `C${neck - width} -43 ${apex - width * .68} ${-length + 10} ${apex - 1.7} ${-length}`,
    `Q${apex} ${-length - 3} ${apex + 1.8} ${-length}`,
    `C${apex + width * .64} ${-length + 13} ${neck + width} -43 ${neck + width} -23Z`,
  ].join(" ");
  return (
    <>
      <path d={body} fill={`url(#${id}-root)`} stroke="#b7d6e7" strokeOpacity=".20" strokeWidth="1" />
      <path d={`M${neck} -20 Q${neck} -39 ${apex} ${-length + 6}`} fill="none" stroke="#213c53" strokeOpacity=".55" strokeWidth="1.6" />
    </>
  );
}

function AnatomicalTooth({ id, tooth, upper, position, group }: {
  id: string;
  tooth: number;
  upper: boolean;
  position: ToothPosition;
  group: keyof typeof toothProfiles;
}) {
  const profile = toothProfiles[group];
  const highlight = tooth === 16;
  return (
    <g data-tooth={tooth} transform={`translate(${position.x} ${position.y}) rotate(${position.angle}) scale(1 ${upper ? 1 : -1})`}>
      {profile.roots.map(([neck, apex, length, width]) => (
        <Root key={neck} id={id} neck={neck} apex={apex} length={length} width={width} />
      ))}
      {highlight && <path d={profile.crown} fill="none" stroke="#38bdf8" strokeWidth="4" opacity=".65" filter={`url(#${id}-crown-glow)`} />}
      <path d={profile.crown} fill={`url(#${id}-enamel)`} stroke={highlight ? "#38bdf8" : "#d5ecf8"}
        strokeOpacity={highlight ? ".78" : ".48"} strokeWidth={highlight ? "1.7" : "1.05"} />
      <path d={profile.crown} transform="translate(0 -5) scale(.62 .64)" fill="none" stroke="#82a6be" strokeOpacity=".42" strokeWidth="1.3" />
    </g>
  );
}

const upperBone = "M175 194C220 161 280 141 342 142C405 142 443 158 494 164C536 170 565 167 600 161C635 167 664 170 706 164C757 158 795 142 858 142C920 141 980 161 1025 194C971 185 922 173 865 180C796 187 760 199 705 202C664 205 635 197 600 198C565 197 536 205 495 202C440 199 404 187 335 180C278 173 229 185 175 194Z";
const lowerBone = "M132 109C137 86 157 78 171 93C191 111 185 152 204 189C224 228 259 248 307 258C373 272 427 274 489 280C534 285 559 287 600 285C641 287 666 285 711 280C773 274 827 272 893 258C941 248 976 228 996 189C1015 152 1009 111 1029 93C1043 78 1063 86 1068 109C1078 163 1060 230 1029 282C999 330 962 351 909 369C816 402 712 413 600 413C488 413 384 402 291 369C238 351 201 330 171 282C140 230 122 163 132 109Z";

function MaxillaryAnatomy() {
  return (
    <g stroke="#a8c8df" strokeLinecap="round">
      <path d="M172 122C213 92 263 69 334 68C385 67 430 80 475 105" fill="none" strokeWidth="3" opacity=".14" />
      <path d="M223 129C237 106 269 92 310 87C357 82 409 94 431 113C451 130 443 149 419 156C391 164 360 153 334 149C303 144 280 148 255 149C230 150 215 142 223 129Z"
        fill="#29455c" fillOpacity=".19" strokeWidth="2" strokeOpacity=".22" />
      <path d="M246 139C274 135 299 136 333 142C359 146 394 155 419 146" fill="none" strokeWidth="2" opacity=".18" />
    </g>
  );
}

export function ShowcaseRadiograph({ id }: { id: string }) {
  return (
    <g aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-film`} cx="49%" cy="48%" r="69%">
          <stop stopColor="#15263a" /><stop offset="1" stopColor="#0b1522" />
        </radialGradient>
        <radialGradient id={`${id}-vignette`} r="68%">
          <stop offset=".48" stopColor="#09121e" stopOpacity="0" />
          <stop offset="1" stopColor="#09121e" stopOpacity=".62" />
        </radialGradient>
        <linearGradient id={`${id}-bone`} x2="0%" y2="100%">
          <stop stopColor="#a0bdd3" stopOpacity=".12" />
          <stop offset=".50" stopColor="#63839d" stopOpacity=".12" />
          <stop offset="1" stopColor="#a0bdd3" stopOpacity=".22" />
        </linearGradient>
        <linearGradient id={`${id}-root`} x2="0%" y2="100%">
          <stop stopColor="#9bc0d8" stopOpacity=".11" />
          <stop offset=".48" stopColor="#9bc0d8" stopOpacity=".32" />
          <stop offset="1" stopColor="#c5e2f3" stopOpacity=".45" />
        </linearGradient>
        <linearGradient id={`${id}-enamel`} x2="0%" y2="100%">
          <stop stopColor="#83aac2" stopOpacity=".49" />
          <stop offset=".57" stopColor="#c2def0" stopOpacity=".70" />
          <stop offset="1" stopColor="#e0f2fe" stopOpacity=".85" />
        </linearGradient>
        <pattern id={`${id}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#95bed8" strokeOpacity=".07" />
        </pattern>
        <filter id={`${id}-crown-glow`} x="-50%" y="-70%" width="200%" height="240%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect width="1200" height="480" fill={`url(#${id}-film)`} />
      <rect width="1200" height="480" fill={`url(#${id}-grid)`} />
      <MaxillaryAnatomy />
      <g transform="translate(1200 0) scale(-1 1)"><MaxillaryAnatomy /></g>
      <path d="M545 137C546 117 560 98 578 89C593 82 607 82 622 89C640 98 654 117 655 137C656 153 643 161 626 161C616 161 608 155 600 155C592 155 584 161 574 161C557 161 544 153 545 137Z"
        fill="#7596ae" fillOpacity=".12" stroke="#a8c8df" strokeOpacity=".14" strokeWidth="2" />
      <path d="M600 100C595 113 604 130 600 148" fill="none" stroke="#a8c8df" strokeOpacity=".16" strokeWidth="2" strokeLinecap="round" />

      <path d={upperBone} fill={`url(#${id}-bone)`} stroke="#9fbfd6" strokeOpacity=".17" strokeWidth="2" />
      <path d={lowerBone} fill={`url(#${id}-bone)`} stroke="#a0bdd3" strokeOpacity=".22" strokeWidth="3" />
      <path d="M153 112C148 172 165 226 190 266C221 315 264 342 325 360C424 389 518 393 600 394C682 393 776 389 875 360C936 342 979 315 1010 266C1035 226 1052 172 1047 112"
        fill="none" stroke="#a5bfd4" strokeWidth="5" strokeOpacity=".17" strokeLinecap="round" />
      <path d="M219 270C263 309 310 327 370 337C423 346 460 345 504 336M981 270C937 309 890 327 830 337C777 346 740 345 696 336"
        fill="none" stroke="#a5bfd4" strokeWidth="2" strokeOpacity=".13" strokeLinecap="round" />
      <path d="M252 208C340 210 416 225 491 235C534 241 565 241 600 242C635 241 666 241 709 235C784 225 860 210 948 208"
        fill="none" stroke="#080f19" strokeWidth="12" strokeOpacity=".45" strokeLinecap="round" />

      {([true, false] as const).flatMap((upper) =>
        ([-1, 1] as const).flatMap((side) => {
          const quadrant = upper ? (side === -1 ? 1 : 2) : (side === -1 ? 4 : 3);
          return (upper ? upperProfiles : lowerProfiles).map((group, index) => {
            const tooth = quadrant * 10 + index + 1;
            if (tooth === 36) return null;
            return <AnatomicalTooth key={tooth} id={id} tooth={tooth} upper={upper} group={group}
              position={tooth === 16 ? toothSites.crown : toothPosition(upper, side, index)} />;
          });
        }),
      )}
      <rect width="1200" height="480" fill={`url(#${id}-vignette)`} />
    </g>
  );
}

export function DentalPieceGradients({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-metal`}><stop stopColor="#557784" /><stop offset=".24" stopColor="#a5c4cb" /><stop offset=".52" stopColor="#f1fbfc" /><stop offset=".78" stopColor="#92b2be" /><stop offset="1" stopColor="#486977" /></linearGradient>
      <linearGradient id={`${id}-ceramic`} x2=".25" y2="1"><stop stopColor="#a3c1cf" /><stop offset=".48" stopColor="#e0f0ef" /><stop offset="1" stopColor="#f8fff9" /></linearGradient>
    </defs>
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
