import { useId } from "react";

export function ToothMark() {
  const gradient = useId();
  const paths = [
    "M18 74C42 38 77 33 115 57C161 87 193 119 241 111C282 105 301 75 343 72",
    "M10 106C46 71 83 85 133 111C185 139 240 136 284 115C302 106 335 100 373 100",
    "M7 139C47 111 82 123 127 147C199 187 271 156 369 151",
    "M9 176C45 148 89 157 128 183C184 220 232 192 327 193",
    "M14 211C44 184 84 194 121 219C185 259 221 231 288 234",
    "M23 242C56 221 83 226 118 254C163 291 208 276 253 276",
    "M39 271C65 260 95 270 121 291C138 305 158 314 173 315C181 294 186 281 200 282C215 283 223 299 232 314L272 313",
    "M59 295C86 289 108 306 129 322L164 338",
    "M82 323C107 321 128 343 151 348C140 361 118 365 103 353",
    "M243 342L278 343",
    "M363 72L381 71M400 70L417 69M390 99L408 98M426 96L448 95M462 93L467 93",
    "M386 151L404 150M423 149L447 146M369 193L388 191M408 189L425 188M443 186L453 185",
    "M315 234L333 233M355 231L375 229M397 228L414 226M433 224L441 223",
    "M277 275L295 274M315 272L333 272M356 270L373 268M393 266L403 266",
    "M291 312L313 311M334 308L353 307M375 305L381 304M296 340L310 340M328 337L344 337",
  ];

  return (
    <svg viewBox="0 24 476 348" fill="none" aria-hidden="true" className="mk-tooth">
      <defs>
        <linearGradient id={gradient} x1="0%" y1="70%" x2="100%" y2="24%">
          <stop stopColor="#2589A8" />
          <stop offset=".5" stopColor="#A4DBBA" />
          <stop offset="1" stopColor="#7AC7DB" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${gradient})`} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d) => <path key={d} d={d} />)}
      </g>
    </svg>
  );
}
