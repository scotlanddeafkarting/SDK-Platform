/** Simple social icons (lucide-react no longer ships brand logos). */
type P = { className?: string };
export const DiscordIcon = ({ className = 'h-5 w-5' }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor"><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.6 0L8.6 3a19.5 19.5 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18a19.7 19.7 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12.2 0l.5.4-2 1L18 21a19.6 19.6 0 0 0 6-3c.5-5.1-.8-9.6-3.7-13.6ZM8 15.3c-1.2 0-2.1-1.1-2.1-2.4S6.8 10.5 8 10.5s2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z" /></svg>
);
export const InstagramIcon = ({ className = 'h-5 w-5' }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
);
export const YouTubeIcon = ({ className = 'h-5 w-5' }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor"><path d="M22 8.2a3 3 0 0 0-2.1-2.1C18 5.6 12 5.6 12 5.6s-6 0-7.9.5A3 3 0 0 0 2 8.2 31 31 0 0 0 1.6 12 31 31 0 0 0 2 15.8a3 3 0 0 0 2.1 2.1c1.9.5 7.9.5 7.9.5s6 0 7.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .4-3.8 31 31 0 0 0-.4-3.8ZM10 15V9l5.2 3L10 15Z" /></svg>
);
export const FacebookIcon = ({ className = 'h-5 w-5' }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor"><path d="M14 8.5h2.5V5H14a4 4 0 0 0-4 4v2H8v3.5h2V22h3.5v-7.5H16l.5-3.5h-3V9.2c0-.4.3-.7.5-.7Z" /></svg>
);
/** Waving Saltire on a pole — same weight and style as the other feature icons. */
export const SaltireIcon = ({ className = 'h-11 w-11' }: P) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <defs>
      <clipPath id="saltire-wave"><path d="M10 9c6-3 11 3 17 0s9-2 13 0v20c-4-2-7-3-13 0s-11-3-17 0Z" /></clipPath>
      <linearGradient id="saltire-shade" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".18" /><stop offset=".5" stopColor="#000" stopOpacity=".18" /><stop offset="1" stopColor="#fff" stopOpacity=".12" /></linearGradient>
    </defs>
    <g clipPath="url(#saltire-wave)">
      <rect x="8" y="4" width="34" height="30" fill="#0065BD" />
      <path d="M10 9 40 29M40 9 10 29" stroke="#fff" strokeWidth="4.2" />
      <rect x="8" y="4" width="34" height="30" fill="url(#saltire-shade)" />
    </g>
    <path d="M10 9c6-3 11 3 17 0s9-2 13 0v20c-4-2-7-3-13 0s-11-3-17 0Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M10 6v37" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

// Circuit silhouette traced from the supplied Larkhall reference image.
export const CircuitIcon = ({ className = 'h-11 w-11' }: P) => (
  <svg viewBox="38 15 330 260" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
    <path d="M101 252 C81 251 55 229 55 210 C54 188 70 162 94 135 L174 58 C201 34 223 28 244 28 C257 27 261 34 264 49 L279 132 C282 144 279 152 272 165 L240 226 C235 236 241 242 249 231 L301 171 C310 160 314 151 312 137 L306 112 C303 99 311 95 325 95 C333 94 335 102 337 112 L346 163 C351 183 345 192 333 196 L306 204 C294 208 289 215 280 225 L254 253 C245 263 233 260 230 250 C225 238 232 219 238 198 L256 145 C260 134 258 125 252 114 L234 83 C226 70 219 69 208 75 L133 113 Q122 118 118 131 L91 199 C86 210 91 214 103 220 C114 225 114 239 108 247 Q105 253 101 252 Z"/>
  </svg>
);

// Scottish thistle traced and simplified from the supplied illustration.
export const ThistleIcon = ({ className = 'h-11 w-11' }: P) => (
  <svg viewBox="65 15 430 540" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M218 151L162 88L217 111L176 60L233 101L203 39L250 91L235 29L266 87L275 24L291 88L315 27L309 94L348 34L332 98L375 49L350 109L395 70L340 150"/>
    <path d="M218 151L208 130L238 159L246 124L258 153L278 119L290 153L305 123L318 158L345 133L336 163"/>
    <path d="M221 160Q192 195 204 250Q215 305 280 311Q344 305 356 250Q368 195 338 160"/>
    <path d="M217 182L181 154L204 199L174 191L201 223L170 239L204 253L191 281L238 299M343 182L370 154L356 199L386 191L359 223L393 239L356 253L370 281L322 299"/>
    <path d="M223 164Q270 218 293 255Q322 292 283 311M248 155L345 269M280 153L358 235M307 154L355 202M337 166Q290 220 264 256Q237 291 278 311M310 154L214 268M279 153L202 235M250 155L205 204"/>
    <path d="M256 307Q271 328 271 363L267 528Q267 543 280 543Q294 543 294 528L289 363Q289 329 304 307"/>
    <path d="M268 517Q230 489 197 492Q218 474 205 465Q180 451 140 458Q163 438 155 426Q139 407 93 404Q124 390 114 372Q101 349 75 337Q102 325 95 307L83 267Q121 303 139 305Q153 307 157 289Q168 344 192 350Q204 352 219 327Q212 378 234 394Q241 398 254 390Q221 435 270 507"/>
    <path d="M293 517Q331 489 364 492Q343 474 356 465Q381 451 429 455Q398 435 407 426Q422 407 469 403Q439 389 449 370Q460 350 485 337Q459 325 466 307L477 267Q441 303 422 305Q408 307 405 289Q394 344 370 350Q358 352 343 327Q350 378 328 394Q321 398 307 390Q340 435 292 507M120 331L267 502M440 331L294 502"/>
  </svg>
);
