THE 6IX GUIDE — STRIPE + NETLIFY PAID ACCESS SETUP

WHAT THIS PACKAGE DOES
- The itinerary HTML is NOT placed in the public folder.
- Netlify serves a guide only after a server-side Stripe Checkout Session verification.
- After the first valid purchase, a signed HttpOnly browser cookie grants access to that itinerary for 365 days.
- The Checkout Session ID is removed from the visible URL immediately after verification.
- A customer who simply types /guide/6ix-views/ without a valid access cookie sees "Purchase required."
- Each Stripe purchase is checked against the product name for the requested itinerary.

IMPORTANT LIMITATION
This is a practical small-business access gate, not full customer-account DRM. Access is remembered on the browser/device that completed checkout. A customer switching devices may need support or a future account/email access system.

STEP 1 — YOUR MAIN SITE IS ALREADY INCLUDED
This package includes the current publish-ready The 6ix Guide main website at:
  public/index.html

It also includes:
  netlify/functions/guide.mjs
  netlify/functions/private-guides/*.html
  netlify.toml

Deploy the ENTIRE package as a Netlify project. Do NOT move the private guide HTML into public/.

STEP 2 — NETLIFY ENVIRONMENT VARIABLES
In Netlify:
Site configuration → Environment variables

Add:
  STRIPE_SECRET_KEY = your Stripe LIVE secret key (starts sk_live_...)
  GUIDE_TOKEN_SECRET = value provided in SETUP_SECRET.txt

Never put either value in HTML or client-side JavaScript.

Optional only if your Stripe product names differ:
  GUIDE_PRODUCTS_JSON = {"6ix-views":["EXACT STRIPE PRODUCT NAME"],"6ix-weekend":["EXACT STRIPE PRODUCT NAME"],"bellinis-bites":["EXACT STRIPE PRODUCT NAME"],"track-by-track":["EXACT STRIPE PRODUCT NAME"]}

Default accepted product names:
  6IX VIEWS
  6IX WEEKEND
  Bellinis and Bites
  Track by Track

STEP 3 — SET EACH STRIPE PAYMENT LINK'S AFTER-PAYMENT REDIRECT
Replace https://YOURDOMAIN.com with your real domain.

6IX VIEWS
https://YOURDOMAIN.com/guide/6ix-views/?session_id={CHECKOUT_SESSION_ID}

6IX WEEKEND
https://YOURDOMAIN.com/guide/6ix-weekend/?session_id={CHECKOUT_SESSION_ID}

BELLINIS AND BITES
https://YOURDOMAIN.com/guide/bellinis-bites/?session_id={CHECKOUT_SESSION_ID}

TRACK BY TRACK
https://YOURDOMAIN.com/guide/track-by-track/?session_id={CHECKOUT_SESSION_ID}

Stripe Dashboard:
Payment Links → choose link → After the payment → Confirmation page → Redirect customers to your website.
Paste the matching URL above. Keep {CHECKOUT_SESSION_ID} exactly as written.

STEP 4 — DEPLOY
Deploy the entire project (not only the public folder) using Netlify's normal project/Git deployment so the Netlify Function is built.
A simple static drag-and-drop of only index.html is NOT enough for this protected version.

STEP 5 — TEST BEFORE REAL SALES
Recommended:
- Clone/create Stripe test-mode Payment Links for the same four products.
- Use sk_test_... as STRIPE_SECRET_KEY in a test Netlify site/deploy.
- Complete a test Checkout.
- Confirm Stripe redirects to the correct /guide/... URL.
- Confirm the guide loads.
- Open a private/incognito window and type the clean guide URL; it should show Purchase required.
- Try a payment from one product against another itinerary URL; it should show Wrong itinerary.
- Then switch production Netlify to sk_live_... and live Payment Links.

STRIPE PRODUCT NAME CHECK
The server currently identifies the purchased itinerary by the Stripe product/line-item name. If your exact Stripe product names do not match the defaults, set GUIDE_PRODUCTS_JSON as described above.

SECURITY NOTES
- Never expose STRIPE_SECRET_KEY or GUIDE_TOKEN_SECRET.
- Only the Netlify server function calls Stripe.
- Guide responses use no-store and noindex headers.
- The source HTML becomes visible to a legitimately unlocked customer, as with any browser-delivered digital content; no web system can prevent an authorized customer from manually copying what they can see.
- For multi-device customer accounts, revocable access, refunds that automatically revoke access, and email login, build a proper customer account/database layer later.

LEGAL / OPERATIONS
The itinerary pages retain the independent/no-affiliation, IP, public/private-property, restaurant, historical activation, transportation, third-party map and general-use disclaimers. This is not legal advice.
