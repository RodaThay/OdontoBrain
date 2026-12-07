import { useId } from "react";
import { dentalPhotos, type PieceKind } from "@/lib/quotes";

export function DentalSymbol({ kind, photo }: { kind: PieceKind; photo?: string }) {
  const id = useId();
  const surface = `${id}-surface`;
  const shadow = `${id}-shadow`;
  if (kind === "crown" || kind === "implant" || kind === "graft") {
    return <image href={photo ?? dentalPhotos[kind]} x={-45} y={-42} width={90} height={84} preserveAspectRatio="xMidYMid meet" />;
  }
  switch (kind) {
    case "bridge":
      return (
        <g fill="#f8fafc" stroke="#94a3b8" strokeWidth={1.8}>
          <path d="M-45 9C-37-14-20-24 0-24S37-14 45 9L37 16C25 2 13-3 0-3S-25 2-37 16Z" fill="#b7c8d4" />
          {[-35, -24, -12, 0, 12, 24, 35].map((x, index) => {
            const y = [9, -1, -6, -8, -6, -1, 9][index];
            return <rect key={x} x={x - 6} y={y - 8} width={12} height={16} rx={4} transform={`rotate(${x * 0.85} ${x} ${y})`} />;
          })}
        </g>
      );
    case "extraction":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <defs>
            <linearGradient id={surface} x1="-24" y1="22" x2="20" y2="-22" gradientUnits="userSpaceOnUse"><stop stopColor="#DC2626" /><stop offset=".72" stopColor="#EF4444" /><stop offset="1" stopColor="#F87171" /></linearGradient>
            <filter id={shadow} x="-.28" y="-.28" width="1.56" height="1.56"><feDropShadow dx="2" dy="3" stdDeviation="1.8" floodColor="#35070c" floodOpacity=".75" /></filter>
          </defs>
          <path d="M-21-20 23 24M23-20-21 24" stroke="#991B1B" strokeWidth="11.3" filter={`url(#${shadow})`} />
          <path d="M-22-22 22 22M22-22-22 22" stroke={`url(#${surface})`} strokeWidth="9.4" />
          <path d="M-23-24-9-10M21-24 8-11M-22 19-14 11" stroke="#fecaca" strokeOpacity=".57" strokeWidth="1.5" />
        </g>
      );
    case "post":
      return (
        <g stroke="#94a3b8" strokeWidth={2} strokeLinejoin="round">
          <path d="M-15-32H15L18-20 11-12H-11L-18-20Z" fill="#f8fafc" />
          <path d="M-6-12H6L2 39H-2Z" fill="#d5e1eb" />
          <path d="M-12-22H12M-5-3H5M-4 5H4M-3 13H3M-3 21H3" fill="none" stroke="#64748b" />
        </g>
      );
    case "braces":
      return (
        <g stroke="#94a3b8" strokeWidth={1.6}>
          {[-33, -17, 0, 17, 33].map((x) => <rect key={x} x={x - 7} y={-19 + Math.abs(x) / 6} width={14} height={30} rx={5} fill="#f8fafc" />)}
          <path d="M-42 1Q0-12 42 1" fill="none" stroke="#64748b" strokeWidth={2.5} />
          {[-33, -17, 0, 17, 33].map((x) => <rect key={x} x={x - 3.5} y={-8 + Math.abs(x) / 7} width={7} height={8} rx={1.6} fill="#b9d2e3" stroke="#64748b" />)}
        </g>
      );
  }
}
