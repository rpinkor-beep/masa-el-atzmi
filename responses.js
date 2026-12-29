import { getStore } from "@netlify/blobs";
const KEYS = ["m", "s", "a", "u", "l", "f"];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const text = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
var responses_default = async (req) => {
  const store = getStore({ name: "masa-responses", consistency: "strong" });
  const url = new URL(req.url);
  if (req.method === "POST") {
    let b;
    try {
      b = await req.json();
    } catch {
      return json({ error: "bad" }, 400);
    }
    const name = text(b?.name, 80), team = text(b?.team, 80);
    if (!ID.test(b?.id ?? "") || !name || !team) return json({ error: "bad" }, 400);
    const answers = {};
    for (const k of KEYS) if (typeof b.answers?.[k] === "string") answers[k] = text(b.answers[k], 1500);
    if (!Object.keys(answers).length) return json({ error: "bad" }, 400);
    await store.setJSON(b.id, { name, team, answers, at: Date.now() });
    return json({ ok: true });
  }
  if (req.headers.get("x-code") !== (Netlify.env.get("FACILITATOR_CODE") || "1234")) return json({ error: "code" }, 401);
  if (req.method === "DELETE") {
    const id = url.searchParams.get("id") ?? "";
    if (!ID.test(id)) return json({ error: "bad" }, 400);
    await store.delete(id);
    return json({ ok: true });
  }
  const { blobs } = await store.list();
  const v = blobs.map((x) => x.key + x.etag).sort().join("|");
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(v)))).map((n) => n.toString(16).padStart(2, "0")).join("");
  if (url.searchParams.get("v") === hash) return json({ v: hash, same: true });
  const rows = await Promise.all(blobs.map(async (x) => {
    const d = await store.get(x.key, { type: "json" });
    return d && { id: x.key, ...d };
  }));
  return json({ v: hash, rows: rows.filter(Boolean).sort((a, b) => b.at - a.at) });
};
const config = { path: "/api/responses", method: ["GET", "POST", "DELETE"] };
export {
  config,
  responses_default as default
};
