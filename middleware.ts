// Reviewed 2026-12-23. Refresh against both feeds when ranges change.
// https://claude.com/crawling/bots.json (the /27 is covered by the /20 below)
// https://platform.claude.com/docs/en/api/ip-addresses (exclude retired IPs)
const crawlerHosts = new Set([
  "34.162.230.222",
  "34.162.244.71",
  "34.162.191.81",
  "34.162.86.102",
  "136.79.143.251",
  "136.83.20.215",
  "34.162.111.78",
  "34.162.90.102",
  "34.162.27.34",
  "34.152.124.140",
  "34.153.21.190",
  "34.186.252.4",
  "34.162.153.71",
]);

function blockedSource(address: string) {
  const ip = address.replace(/^::ffff:/i, "");
  // 2607:6bc0::/48, including compressed and expanded forms.
  if (/^2607:6bc0:(?:[:]|0{1,4}:)/i.test(ip)) return true;
  if (crawlerHosts.has(ip)) return true;
  const octets = ip.split(".").map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return false;
  const [a, b, c] = octets;
  return (
    (a === 216 && b === 73 && c >= 216 && c <= 219) || // /22
    (a === 160 && b === 79 && c >= 104 && c <= 111) || // /21 includes API /23
    (a === 153 && b === 61 && c >= 208 && c <= 227)
  ); // /20 plus 224/22
}

const bots = [
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Claude-Agent",
  "anthropic-ai",
  "Claude-Web",
];
const agentPattern = new RegExp("\\b(" + bots.join("|") + ")\\b", "i");
const robots = bots.map((bot) => "User-agent: " + bot + "\nDisallow: /\n").join("\n");

// Best-effort per-worker limits. Set an additional shared quota at the proxy.
const counters = new Map<string, { until: number; count: number }>();
function overQuota(req: Request) {
  const now = Date.now(),
    key = req.headers.get("cf-connecting-ip") || "shared";
  const entry = counters.get(key);
  if (entry && entry.until > now) return ++entry.count > 60;
  if (counters.size >= 4096) {
    for (const [k, v] of counters) if (v.until <= now) counters.delete(k);
    if (counters.size >= 4096) return true;
  }
  counters.set(key, { until: now + 60000, count: 1 });
  return false;
}
export function middleware(request: Request) {
  if (new URL(request.url).pathname === "/robots.txt") {
    return new Response(robots, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  // Deploy behind Cloudflare where the edge sets this header. Never trust X-Forwarded-For.
  if (
    agentPattern.test(request.headers.get("user-agent") ?? "") ||
    blockedSource(request.headers.get("cf-connecting-ip") ?? "")
  ) {
    return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (new URL(request.url).pathname.startsWith("/api/")) {
    if (Number(request.headers.get("content-length")) > 8192)
      return new Response(null, { status: 413 });
    if (overQuota(request))
      return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
  }
}
