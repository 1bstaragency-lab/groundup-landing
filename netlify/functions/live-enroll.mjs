import { createHash } from "node:crypto";
export const config = {
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip"] },
};
export default async function enroll(req) {
  const reply = (status, body = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (req.method !== "POST") return reply(405);
  const input = await req.json().catch(() => null);
  if (
    typeof input?.code !== "string" ||
    createHash("sha256").update(input.code).digest("hex") !==
      "ffb6b26bda6368cdc99ab53e2b454074307b7df75924f598c59047f8bc0db2d9"
  )
    return reply(403);
  if (input.action === "check") return reply(200);
  const { email, password, artist } = input;
  if (
    input.action !== "register" ||
    ![email, password, artist].every(
      (x) => typeof x === "string" && x.trim(),
    ) ||
    password.length < 8 ||
    artist.length > 60
  )
    return reply(400);
  const base = process.env.VITE_SUPABASE_URL;
  const apikey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!base || !apikey) return reply(503);
  const res = await fetch(
    base +
      "/auth/v1/signup?redirect_to=" +
      encodeURIComponent("https://groundupapp.com/live/"),
    {
      method: "POST",
      headers: { apikey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, data: { artist_name: artist } }),
    },
  );
  const data = await res.json();
  if (!res.ok) return reply(res.status, { message: data.msg || data.message });
  return reply(
    200,
    data.access_token
      ? { access_token: data.access_token, refresh_token: data.refresh_token }
      : { confirm: true },
  );
}
