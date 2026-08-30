import crypto from "node:crypto";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const DEFAULT_PRODUCTS = {
  "6ix-views": ["6IX VIEWS", "6ix views"],
  "6ix-weekend": ["6IX WEEKEND", "6ix weekend"],
  "bellinis-bites": ["Bellinis and Bites", "BELLINIS AND BITES", "Bellinis & Bites"],
  "track-by-track": ["Track by Track", "TRACK BY TRACK"]
};

const COOKIE_DAYS = 365;

function norm(v = "") {
  return String(v).trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function b64url(input) {
  return Buffer.from(input).toString("base64url");
}
function sign(payload, secret) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}
function verifyToken(token, secret, slug) {
  try {
    const [body, sig] = token.split(".");
    if (!body || !sig) return false;
    const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
    if (sig.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return payload.slug === slug && payload.exp > Math.floor(Date.now()/1000);
  } catch {
    return false;
  }
}
function cookies(header = "") {
  return Object.fromEntries(header.split(";").map(v => {
    const i = v.indexOf("=");
    if (i < 0) return [v.trim(), ""];
    return [v.slice(0, i).trim(), decodeURIComponent(v.slice(i + 1))];
  }).filter(([k]) => k));
}
function escapeHtml(s="") {
  return String(s).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}
function denied(title, message, status=403) {
  return {
    statusCode: status,
    headers: {"Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store"},
    body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escapeHtml(title)} — The 6ix Guide</title>
    <style>
    body{margin:0;background:#070707;color:#f3ecd9;font-family:Arial,sans-serif;min-height:100vh;display:grid;place-items:center}
    main{width:min(620px,88vw);border:1px solid #2b2b2b;background:#111;padding:34px}
    .k{font:700 11px monospace;letter-spacing:.16em;color:#d6aa45}.big{font-size:42px;font-weight:900;margin:10px 0 16px}
    p{line-height:1.6;color:#c8c1b1}a{color:#d6aa45}.small{font-size:12px;color:#888;margin-top:25px}
    </style></head><body><main><div class="k">THE 6IX GUIDE / PAID ACCESS</div>
    <div class="big">${escapeHtml(title)}</div><p>${escapeHtml(message)}</p>
    <p><a href="/">Return to The 6ix Guide</a></p>
    <div class="small">Independent Toronto guide — not affiliated with, endorsed by, or produced in partnership with the artist or his label.</div>
    </main></body></html>`
  };
}

async function stripeSession(sessionId, secretKey) {
  const url = new URL(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
  url.searchParams.append("expand[]", "line_items.data.price.product");
  const r = await fetch(url, {
    headers: {Authorization: `Bearer ${secretKey}`}
  });
  if (!r.ok) {
    const text = await r.text();
    throw new Error(`Stripe ${r.status}: ${text.slice(0,300)}`);
  }
  return await r.json();
}

function productNames(session) {
  const items = session?.line_items?.data || [];
  const names = [];
  for (const item of items) {
    const product = item?.price?.product;
    if (product && typeof product === "object" && product.name) names.push(product.name);
    if (item?.description) names.push(item.description);
  }
  return names;
}

export async function handler(event) {
  const slug = event.queryStringParameters?.slug || "";
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_PRODUCTS, slug)) {
    return denied("Guide not found", "This itinerary does not exist.", 404);
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  const tokenSecret = process.env.GUIDE_TOKEN_SECRET;
  if (!stripeSecret || !tokenSecret) {
    console.error("Missing STRIPE_SECRET_KEY or GUIDE_TOKEN_SECRET");
    return denied("Setup incomplete", "Paid access has not been configured on this deployment yet.", 503);
  }

  const cookieName = `sixguide_${slug.replace(/-/g, "_")}`;
  const c = cookies(event.headers?.cookie || event.headers?.Cookie || "");
  if (c[cookieName] && verifyToken(c[cookieName], tokenSecret, slug)) {
    const path = fileURLToPath(new URL(`./private-guides/${slug}.html`, import.meta.url));
    const body = await fs.readFile(path, "utf8");
    return {
      statusCode: 200,
      headers: {
        "Content-Type":"text/html; charset=utf-8",
        "Cache-Control":"private, no-store",
        "X-Robots-Tag":"noindex, nofollow, noarchive"
      },
      body
    };
  }

  const sessionId = event.queryStringParameters?.session_id;
  if (!sessionId || !sessionId.startsWith("cs_")) {
    return denied("Purchase required", "This itinerary is available after purchase. Buy it from the main site and Stripe will unlock this page automatically.", 402);
  }

  try {
    const session = await stripeSession(sessionId, stripeSecret);

    // Payment must actually be settled. This prevents a completed but unpaid/delayed session from unlocking.
    if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
      return denied("Payment processing", "Stripe has not marked this Checkout Session as paid yet. If you used a delayed payment method, try this link again after payment clears.", 402);
    }

    // Optional exact mapping can be supplied as JSON in Netlify env:
    // {"6ix-views":["Your exact Stripe product name"], ...}
    let mapping = DEFAULT_PRODUCTS;
    if (process.env.GUIDE_PRODUCTS_JSON) {
      try {
        mapping = {...DEFAULT_PRODUCTS, ...JSON.parse(process.env.GUIDE_PRODUCTS_JSON)};
      } catch (e) {
        console.error("Invalid GUIDE_PRODUCTS_JSON", e);
      }
    }

    const bought = productNames(session).map(norm);
    const expected = (mapping[slug] || []).map(norm);
    const matches = bought.some(name => expected.includes(name));

    if (!matches) {
      console.warn("Product mismatch", {slug, bought, expected});
      return denied("Wrong itinerary", "This payment is valid, but it does not match this itinerary. Return to the guide link for the product you purchased.", 403);
    }

    const now = Math.floor(Date.now()/1000);
    const token = sign({
      slug,
      sid: session.id,
      iat: now,
      exp: now + COOKIE_DAYS * 86400
    }, tokenSecret);

    const cleanPath = `/guide/${slug}/`;
    return {
      statusCode: 302,
      headers: {
        "Location": cleanPath,
        "Cache-Control":"no-store",
        "Set-Cookie": `${cookieName}=${encodeURIComponent(token)}; Path=/guide/${slug}; Max-Age=${COOKIE_DAYS*86400}; HttpOnly; Secure; SameSite=Lax`
      },
      body: ""
    };
  } catch (err) {
    console.error(err);
    return denied("Could not verify purchase", "We could not verify this Stripe purchase right now. Please retry your post-payment link or contact support.", 502);
  }
}
