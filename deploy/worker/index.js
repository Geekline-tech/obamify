const SHARE_TTL = 60 * 60 * 24 * 90;
const MAX_BODY = 2 * 1024 * 1024;
const ALPHABET = "0123456789abcdefghijkmnopqrstuvwxyz";

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });

const newId = (len = 9) => {
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
};

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type",
};

async function api(request, env, url) {
  const { pathname } = url;

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  if (pathname === "/api/health") {
    return json(
      {
        ok: true,
        service: "obamify",
        storage: Boolean(env.SHARES),
        now: new Date().toISOString(),
      },
      200,
      cors
    );
  }

  if (pathname === "/api/share" && request.method === "POST") {
    if (!env.SHARES) return json({ error: "kv_not_configured" }, 503, cors);
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "payload_too_large" }, 413, cors);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: "invalid_json" }, 400, cors);
    }
    if (!body || typeof body !== "object") return json({ error: "invalid_payload" }, 400, cors);
    const id = newId();
    await env.SHARES.put(`share:${id}`, text, { expirationTtl: SHARE_TTL });
    return json({ id, url: `${url.origin}/?p=${id}` }, 201, cors);
  }

  if (pathname.startsWith("/api/share/") && request.method === "GET") {
    if (!env.SHARES) return json({ error: "kv_not_configured" }, 503, cors);
    const id = pathname.slice("/api/share/".length);
    if (!/^[a-z0-9]{4,32}$/.test(id)) return json({ error: "bad_id" }, 400, cors);
    const value = await env.SHARES.get(`share:${id}`);
    if (value === null) return json({ error: "not_found" }, 404, cors);
    return new Response(value, {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60", ...cors },
    });
  }

  if (pathname === "/api/shares" && request.method === "GET") {
    if (!env.SHARES) return json({ error: "kv_not_configured" }, 503, cors);
    const list = await env.SHARES.list({ prefix: "share:", limit: 50 });
    return json({ count: list.keys.length, ids: list.keys.map((k) => k.name.slice(6)) }, 200, cors);
  }

  return json({ error: "not_found" }, 404, cors);
}

function decorate(res, url) {
  const headers = new Headers(res.headers);
  const p = url.pathname;
  const hashed = /-[0-9a-f]{8,}\.(js|wasm|css)$/.test(p);
  if (hashed || p.startsWith("/assets/")) {
    headers.set("cache-control", "public, max-age=31536000, immutable");
  } else if (p.endsWith(".wasm")) {
    headers.set("content-type", "application/wasm");
    headers.set("cache-control", "public, max-age=600, stale-while-revalidate=604800");
  } else if (p.endsWith(".js")) {
    headers.set("cache-control", "public, max-age=600, stale-while-revalidate=604800");
  } else if (p === "/" || p.endsWith(".html")) {
    headers.set("cache-control", "public, max-age=0, must-revalidate");
  }
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await api(request, env, url);
      } catch (err) {
        return json({ error: "internal_error", detail: String(err) }, 500, cors);
      }
    }
    const res = await env.ASSETS.fetch(request);
    return decorate(res, url);
  },
};
