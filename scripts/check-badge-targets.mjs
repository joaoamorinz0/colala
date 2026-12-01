// Falha se a meta fixa do front (PROGRESS_TARGET) divergir da descrição do badge no banco.
// Uso: node --env-file=.env scripts/check-badge-targets.mjs
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/profile/passport-section.tsx", "utf8");
const front = Number(/five_places:\s*(\d+)/.exec(src)?.[1]);
const words = { três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, dez: 10 };

const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const res = await fetch(
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/badges?select=description&code=eq.five_places`,
  { headers: { apikey: key, Authorization: `Bearer ${key}` } },
);
const [row] = await res.json();
const db = Object.entries(words).find(([w]) => row?.description?.toLowerCase().includes(w))?.[1];
if (!db || db !== front) {
  console.error(`FALHOU: front=${front} banco=${db} ("${row?.description}")`);
  process.exit(1);
}
console.log(`ok: five_places = ${front}`);
