# Stripe integration: remaining steps

The family dashboard takes card payments with Stripe Checkout's **embedded form**,
configured in Checkout Studio. The dashboard already created Checkout Sessions, so the
existing call was updated in place (not duplicated) and the "redirect to Stripe" button
was replaced by the form, which now opens right on the dashboard.

## Values to Replace

**None.** The two placeholder-style parameters already have real values in the code:

**Files containing these parameters:**
- [lib/portal/stripe.ts](lib/portal/stripe.ts)

| Field | Current Value | Notes |
|-------|--------------|-------|
| mode | `payment` | Correct: program payments are one-time charges, not subscriptions. |
| line_items | Two `price_data` lines built per payment: the amount the family chose ("Irish Life Experience — payment for &lt;student&gt;") and a **3% card processing fee** line | No Stripe Price ID is needed: families pay their next installment or full balance, which differs per student. |

## Configured Parameters

These parameters were configured in Checkout Studio and are already set.

**Files containing these parameters:**
- [lib/portal/stripe.ts](lib/portal/stripe.ts) (server: Checkout Session parameters and API version)
- [app/portal/PayOnline.tsx](app/portal/PayOnline.tsx) (browser: Stripe.js, beta flag, appearance, form)

| Parameter | Value |
|-----------|-------|
| ui_mode | `form` |
| billing_address_collection | `auto` |
| phone_number_collection | `{ enabled: false }` |
| automatic_tax | `{ enabled: false }` |
| submit_type | `auto` |
| name_collection | individual: enabled, optional; business: enabled, optional |
| integration_identifier | `custom_embedded_web_0001` |
| payment_method_collection | not sent (Stripe only allows it for subscriptions; this is `mode: payment`) |
| Stripe API version | `2026-03-25.dahlia; custom_checkout_payment_form_preview=v1` (sent as the `Stripe-Version` header) |
| Stripe.js | `https://js.stripe.com/dahlia/stripe.js`, loaded from Stripe (never bundled) |
| Stripe.js beta | `custom_checkout_payment_form_1` |
| Form layout | `expanded` |
| Appearance | theme `stripe`, labels `auto`, inputs `spaced`, primary `#0570de`, radius `4px`, base font `16px` |

Kept from the existing integration because the dashboard depends on them:
`customer_email` (the signed-in parent), `metadata[enrollmentId]` and
`payment_intent_data[metadata][enrollmentId]` (link the payment to the student), and
`return_url` (the embedded form's replacement for `success_url`/`cancel_url`, which it
doesn't accept). The return page records the payment.

**SDK version note:** the site calls Stripe's REST API directly and has no Stripe SDK
installed, so the SDK-version rule for `ui_mode` doesn't apply; `form` is used. If a Node
SDK is ever added, it must be version 21.0.0 or later for `form`.

## Card processing fee (3%), cards only

The dashboard's **Make a payment** section asks two things: how much (next payment or full
balance), then how to pay. Each option shows its total, and the Stripe form then offers **only**
that method (`payment_method_types` with one entry), so a card can't skip the fee:

| Option | Stripe method | Fee |
|--------|---------------|-----|
| Credit or debit card (incl. Apple Pay / Google Pay) | `card` | 3% added as "Card processing fee (3%)" (`CARD_FEE_RATE` in [lib/portal/stripe.ts](lib/portal/stripe.ts)) |
| Klarna | `klarna` | none |
| Affirm | `affirm` | none |
| U.S. bank account (ACH) | `us_bank_account` | none |
| Check by mail | (no Stripe) | none; shows the mailing address |

Klarna, Affirm and U.S. bank account must stay turned on in Stripe → Settings → Payment
methods, in live mode too.

Families see every total before choosing. Only the payment itself is credited to the balance;
any fee is stored with the payment and shown on Staff → Payments and in the payments download.
Bank (ACH) payments take a few business days: the family sees "your bank payment is on its
way", and the payment appears once Stripe reports it cleared (via the webhook, so
`checkout.session.async_payment_succeeded` must be selected on the webhook too).

**Confirmed by ILE (October 2026):** the 3% card fee is correct as set up.

**Debit cards:** Stripe's form can't tell a credit card from a debit card before the payment,
so the 3% fee applies to debit cards paid on the card form as well. Card-network rules don't
allow surcharging debit cards. To charge credit cards only, Stripe's *automatic surcharge*
(currently a private preview, needing a surcharge-provider app such as Yeeld or InterPayments)
can replace the fee line later. Confirm the approach with Stripe or an accountant, and register
surcharging with Visa/Mastercard if required, before using live keys.

## Setup

### Environment variables (server only; never in code or git)

Add to the `ile` pm2 app's environment (see PORTAL.md → Server setup):

| Variable | Value | Where to find it |
|----------|-------|------------------|
| `STRIPE_SECRET_KEY` | `sk_live_…` (`sk_test_…` while testing) | Stripe Dashboard → Developers → API keys |
| `STRIPE_PUBLISHABLE_KEY` | `pk_live_…` (`pk_test_…` while testing) | Same page. It's public by design: the server hands it to the browser for the form. |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` | Stripe Dashboard → Developers → Webhooks → add endpoint `https://irishlifeexperience.com/api/stripe/webhook/` for the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then reveal its signing secret |

"Pay online" stays hidden until **both** API keys are set. No new packages to install.

Use a matching pair: both test keys, or both live keys.

### Stripe Dashboard settings

- **Payment methods:** Settings → Payment methods decides what the form offers (cards,
  Apple Pay, Google Pay, Link…).
- **Branding / statement descriptor:** Settings → Business → Public details and Branding.
- **Checkout Studio:** this integration's sessions are labelled `custom_embedded_web_0001`,
  so you can see its conversion there.

## How it works

1. A parent signs in and opens their student's dashboard. Under **Payments** they pick
   "Next payment" or "Full balance" and click **Pay securely with Stripe**.
2. The browser asks [app/portal/pay/session/route.ts](app/portal/pay/session/route.ts) for
   a session. The server checks the parent is signed in and on that student's account,
   works out the amount (never more than is owed), creates the Checkout Session
   ([lib/portal/stripe.ts](lib/portal/stripe.ts)) and returns only its `client_secret`.
3. [app/portal/PayOnline.tsx](app/portal/PayOnline.tsx) loads Stripe.js and mounts the
   embedded form on the page. Card details go straight to Stripe.
4. After paying, Stripe sends the parent back to the dashboard (`return_url`), which
   checks the session with Stripe and records the payment (method "card", note "Paid
   online", with the card fee noted). The webhook ([app/api/stripe/webhook/route.ts](app/api/stripe/webhook/route.ts))
   records it too, in case the parent closes the page first. Each session is only ever
   recorded once.
5. The balance, schedule and staff Payments page update straight away.

**New files:** `app/portal/PayOnline.tsx`, `app/portal/pay/session/route.ts`.
**Changed:** `lib/portal/stripe.ts`, `app/portal/FamilyDashboard.tsx`, `lib/portal/actions.ts`
(the old redirect action was removed).

## Testing

Use **test keys** first (on the test site or locally; never on the live site):

| Scenario | Card number |
|----------|-------------|
| Payment succeeds | 4242 4242 4242 4242 |
| Needs 3D Secure authentication | 4000 0025 0000 3155 |
| Declined | 4000 0000 0000 9995 |

Any future expiry date, any 3-digit CVC, any postcode. Check that the payment appears on
the family's dashboard and in Staff → Payments, and in the Stripe Dashboard under
Payments (test mode).

For the webhook while testing locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook/`
prints a temporary `whsec_…` to use as `STRIPE_WEBHOOK_SECRET`.

## Next steps

- Edwin: add the three variables on the server (test keys on the test site first, then
  live keys on production) and restart the app.
- Make one small real payment with a staff card after switching to live keys, then refund
  it from the Stripe Dashboard.
- Refunds are made in the Stripe Dashboard; then remove or adjust the payment in Staff →
  student → Payments so the balance matches.

## Resources

- https://support.stripe.com
- https://docs.stripe.com/mcp
- https://docs.stripe.com/checkout/form/quickstart
