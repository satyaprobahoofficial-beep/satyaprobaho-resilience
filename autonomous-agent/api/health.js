const BASE = "https://satyaprobaho.satyaprobaho.workers.dev";
const UA = "SatyaprobahoHealthAgent/1.0 (+https://satyaprobaho-autonomous-agent.vercel.app)";
async function probe(path, userAgent = UA) {
  const started = Date.now();
  try {
    const response = await fetch(BASE + path, { headers: { "user-agent": userAgent }, signal: AbortSignal.timeout(9000), redirect: "follow" });
    const body = await response.text();
    return { url: BASE + path, status: response.status, ok: response.ok, ms: Date.now() - started, contentType: response.headers.get("content-type") || "", bytes: new TextEncoder().encode(body).length, body };
  } catch (error) {
    return { url: BASE + path, status: 0, ok: false, ms: Date.now() - started, error: String(error).slice(0, 180) };
  }
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  res.setHeader("Cache-Control", "no-store");
  const [home, robots, sitemap, newsSitemap, googlebotHome] = await Promise.all([
    probe("/"), probe("/robots.txt"), probe("/sitemap.xml"), probe("/news-sitemap.xml"),
    probe("/", "Googlebot")
  ]);
  const html = home.body || "";
  const canonical = /<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']+["']/i.test(html) || /<link[^>]+href=["'][^"']+["'][^>]+rel=["']canonical["']/i.test(html);
  const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html) || /<meta[^>]+content=["'][^"']*noindex[^"']*["'][^>]+name=["']robots["']/i.test(html);
  const locs = [...(newsSitemap.body || "").matchAll(/<loc>\s*(https?:\/\/[^<]+)\s*<\/loc>/gi)].map(m => m[1].trim());
  let article = null;
  if (locs.length) {
    try {
      const u = new URL(locs[0]);
      if (u.protocol === "https:" && (u.hostname === "satyaprobaho.satyaprobaho.workers.dev" || u.hostname === "satyaprobaho-public.vercel.app")) {
        const started = Date.now();
        const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(9000), redirect: "follow" });
        const body = await r.text();
        article = { url: u.toString(), status: r.status, ok: r.ok, ms: Date.now() - started, hasReadableBody: body.length > 1200 && !/404|not found/i.test(body.slice(0, 500)) };
      }
    } catch (e) { article = { url: locs[0], status: 0, ok: false, error: String(e).slice(0, 160) }; }
  }
  const clean = x => { if (!x) return null; const { body, ...safe } = x; return safe; };
  return res.status(200).json({
    checkedAt: new Date().toISOString(),
    checks: [
      { name: "Worker homepage", ...clean(home) },
      { name: "robots.txt", ...clean(robots) },
      { name: "sitemap.xml", ...clean(sitemap), locationCount: ((sitemap.body || "").match(/<loc>/gi) || []).length },
      { name: "news-sitemap.xml", ...clean(newsSitemap), locationCount: locs.length },
      { name: "Sitemap article URL", ...(article || { ok: false, status: 0, error: "No article URL found in news-sitemap.xml" }) },
      { name: "Canonical ও noindex", ok: home.ok && canonical && !noindex, canonical, noindex, status: home.status },
      { name: "Googlebot response", ...clean(googlebotHome) },
      { name: "Deplexo Health API", ok: false, status: 0, note: "Health API endpoint/contract is not configured; not tested" }
    ]
  });
};