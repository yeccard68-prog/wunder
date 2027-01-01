// The picture of a word in the "Sprachreise": an emoji, a large digit ("num:7") or one of these small drawings ("svg:…")
// for what no emoji shows. The word always stands next to it, so the picture itself is hidden from screen readers.
import type { ReactNode } from "react";

const Tag = ({ price }: { price: string }) => (
  <>
    <path d="M14 29h47l27 22-27 22H14a6 6 0 0 1-6-6V35a6 6 0 0 1 6-6Z" fill="#f6c453" stroke="#7a4d12" strokeWidth="3" strokeLinejoin="round" />
    <circle cx="73" cy="51" r="4" fill="#7a4d12" />
    <text x="37" y="58" textAnchor="middle" fontSize="20" fontWeight="700" fill="#4a2d08">{price}</text>
  </>
);
/** A calendar sheet with the seven days of a week, one of them marked. */
const Week = ({ day }: { day: number }) => (
  <>
    <rect x="7" y="18" width="86" height="68" rx="10" fill="#fff" stroke="#c9c2b6" strokeWidth="2" />
    <path d="M7 28a10 10 0 0 1 10-10h66a10 10 0 0 1 10 10v12H7Z" fill="#1f7a8c" />
    <path d="M27 11v14M73 11v14" stroke="#7d8a8e" strokeWidth="5" strokeLinecap="round" />
    {[1, 2, 3, 4, 5, 6, 7].map((n) => <circle key={n} cx={8 + n * 10.5} cy={63} r={n === day ? 7 : 3.4} fill={n === day ? "#e4572e" : "#c4ced1"} />)}
  </>
);
const DRAWING: Record<string, ReactNode> = {
  dear: <Tag price="999 €" />,
  cheap: <Tag price="1 €" />,
  window: (
    <>
      <rect x="14" y="8" width="72" height="76" rx="6" fill="#b98352" />
      <rect x="21" y="15" width="58" height="62" fill="#bfe3f2" />
      <circle cx="64" cy="30" r="8" fill="#ffd166" />
      <path d="M21 64c12-14 22-14 32-4s18 6 26-2v19H21Z" fill="#7fb069" />
      <path d="M50 15v62M21 44h58" stroke="#b98352" strokeWidth="5" />
      <rect x="8" y="82" width="84" height="9" rx="4" fill="#8f5f36" />
    </>
  ),
  table: (
    <>
      <path d="M22 46 16 88M78 46l6 42M36 46l-2 30M64 46l2 30" stroke="#8f5f36" strokeWidth="6" strokeLinecap="round" />
      <path d="M18 32h64l10 14H8Z" fill="#d49b63" />
      <rect x="8" y="45" width="84" height="7" rx="3" fill="#b07a48" />
    </>
  ),
};

export default function Picture({ pic, size = 96 }: { pic: string; size?: number }) {
  const [kind, name] = pic.split(":");
  if (kind === "num") return <span aria-hidden className="tnum inline-block text-center font-display font-semibold" style={{ fontSize: size * 0.86, lineHeight: `${size}px`, minWidth: size, color: "var(--language)" }}>{name}</span>;
  if (kind === "svg") return <svg aria-hidden viewBox="0 0 100 100" width={size} height={size} className="inline-block shrink-0">{name.startsWith("day") ? <Week day={Number(name.slice(3))} /> : DRAWING[name]}</svg>;
  return <span aria-hidden className="inline-block text-center" style={{ fontSize: size * 0.78, lineHeight: `${size}px`, minWidth: size }}>{pic}</span>;
}
