const BASE = "https://satyaprobaho.satyaprobaho.workers.dev";
const SUPABASE_URL = "https://lqyxzdiklwzashcxhaww.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_8_lb5WSP1EerYUZFrrACmw_xxuGpOxp";
const UA = "SatyaprobahoHealthAgent/1.1 (+https://satyaprobaho-autonomous-agent.vercel.app)";
async function probeUrl(url, headers = {}, userAgent = UA) {
  const started = Date.now();
  try {
    const response = await fetch(url, { headers: { "user-agent": userAgent, ...headers }, signal: AbortSignal.timeout(9000), redirect: "follow" });
    const body = await response.text();
    return { url, status: response.status, ok: response.ok, ms: Date.now() - started, contentType: response.headers.get("content-type") || "", bytes: new TextEncoder().encode(body).length, body };
  } catch (error) {
    return { url, status: 0, ok: false, ms: Date.now() - started, error: String(error).slice(0, 180) };
  }
}
async function probe(path, userAgent = UA) {
  return probeUrl(BASE + path, {}, userAgent);
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  res.setHeader("Cache-Control", "no-store");
  const importedUrl = new URL("/rest/v1/imported_headlines", SUPABASE_URL);
  importedUrl.searchParams.set("select", "id");
  importedUrl.searchParams.set("limit", "1");
  const [home, robots, sitemap, newsSitemap, googlebotHome, supabaseApi] = await Promise.all([
    probe("/"), probe("/robots.txt"), probe("/sitemap.xml"), probe("/news-sitemap.xml"),
    probe("/", "Googlebot"),
    probeUrl(importedUrl.toString(), { apikey: SUPABASE_PUBLISHABLE_KEY })
  ]);
  const html = home.body || "";
  const canonical = /<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']+["']/i.test(html) || /<link[^>]+href=["'][^"']+["'][^>]+rel=["']canonical["']/i.test(html);
  const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html) || /<meta[^>]+content=["'][^"']*noindex[^"']*["'][^>]+name=["']robots["']/i.test(html);
  const extractLocations = body => [...(body || "").matchAll(/<loc>\\s*(https?:\\/\\/[^<]+)\\s*<\\/loc>/gi)].map(m => m[1].trim());
  const newsLocs = extractLocations(newsSitemap.body);
  const sitemapLocs = extractLocations(sitemap.body);
  // Google News sitemap only contains very recent original stories; use the
  // regular sitemap to verify article routing when no fresh News URLs exist.
  const locs = newsLocs.length ? newsLocs : sitemapLocs.filter(url => /\\/article\\//i.test(url));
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
  const quotaNote = supabaseApi.status === 402
    ? "HTTP 402: organization quota restriction (exceed_egress_quota). Changing anon SELECT policy cannot bypass this billing-level restriction."
    : supabaseApi.ok ? "Data API responded successfully."
    : "Data API did not return a successful response; inspect status and project quota.";
  return res.status(200).json({
    checkedAt: new Date().toISOString(),
    checks: [
      { name: "Worker homepage", ...clean(home) },
      { name: "robots.txt", ...clean(robots) },
      { name: "sitemap.xml", ...clean(sitemap), locationCount: ((sitemap.body || "").match(/<loc>/gi) || []).length },
      { name: "news-sitemap.xml", ...clean(newsSitemap), locationCount: newsLocs.length, note: newsLocs.length ? "Recent news URLs are listed." : "No fresh Google News URLs; article validation uses the regular sitemap." },
      { name: "Sitemap article URL", ...(article || { ok: false, status: 0, error: "No article URL found in news-sitemap.xml" }) },
      { name: "Canonical ও noindex", ok: home.ok && canonical && !noindex, canonical, noindex, status: home.status },
      { name: "Googlebot response", ...clean(googlebotHome) },
      { name: "Supabase Data API", ...clean(supabaseApi), note: quotaNote },
      { name: "Deplexo Health API", ok: false, status: 0, note: "Health API endpoint/contract is not configured; not tested" }
    ]
  });
};
