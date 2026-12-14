// Positions are in the 1200 × 480 viewport of the demo radiograph.
export const toothSites = {
  implant: { x: 814, y: 245, angle: -18 }, // FDI 36
  crown: { x: 374, y: 200, angle: 5 }, // FDI 16
};

export function DentalPieceGradients({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-metal`}><stop stopColor="#557784" /><stop offset=".24" stopColor="#a5c4cb" /><stop offset=".52" stopColor="#f1fbfc" /><stop offset=".78" stopColor="#92b2be" /><stop offset="1" stopColor="#486977" /></linearGradient>
      <linearGradient id={`${id}-ceramic`} x2=".25" y2="1"><stop stopColor="#a3c1cf" /><stop offset=".48" stopColor="#e0f0ef" /><stop offset="1" stopColor="#f8fff9" /></linearGradient>
    </defs>
  );
};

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
