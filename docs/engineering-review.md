# Engineering review

December 2026. Scope: sign-in, roles, catalog, cart, checkout, payments, stock, seller and admin panels, moderation, the reader assistant, email, tests and documentation.

## Findings and changes

| # | Severity | Finding | Change |
|---|---|---|---|
| 1 | High | A buyer who paid after the 30-minute hold, or on a second attempt after a declined one, was charged and got nothing: the notification counted as a duplicate, with no order, refund or notice | The money is booked in the ledger and a refund is requested. New **Refunds to make** list in `/admin/payouts` |
| 2 | High | Checkouts, declined payments and expiring orders of the same books could deadlock. In a test with 16 orders at once, 10 failed in one run and 5 in another | Rows are locked in one order, and each expired order has its own transaction |
| 3 | High | A seller who saved only a new price also saved the stock their form had shown, putting copies sold meanwhile back on sale | The stock typed is applied as a change |
| 4 | High | A used copy that had been sold could be put back in stock and sold again, moving its ownership and notes to the second buyer | Refused; the seller creates a new listing |
| 5 | Medium | If the payment page couldn't be opened, the buyer saw an error, lost the cart, and the books stayed held | The order is undone and the cart comes back |
| 6 | Medium | An author could put back a review a moderator had hidden, by editing it | It goes to the moderation queue |
| 7 | Medium | Books of a suspended shop returned to sale when an unpaid order expired, and could be bought from a cart | They return paused, and can't be bought |
| 8 | Medium | A payment of the wrong amount was only noted in the audit log | It also becomes a refund to make |
| 9 | Medium | A late notification could overwrite which transaction had paid an order | A captured payment is final. Reversals at the provider go to the audit log |
| 10 | Medium | The help page didn't say that messages could go to an external AI service | It does when one is connected, with what it receives |
| 11 | Low | A Wompi event says which fields its checksum covers; the code didn't check that the amount and status were among them | Required |
| 12 | Low | Signing in with a passkey right after the page loaded could fail, because the button and the autofill shared one challenge | The button waits, and retries once with a new challenge |
| 13 | Low | Messages to the assistant had no limit when no AI service was connected. Requests to the email and payment providers had no time limit | Limits added |

Prices, commissions, shipping, promotions and hold times are the same.

## The AI provider

**Where it was.** One file called Anthropic's API through `@anthropic-ai/sdk`: `src/lib/support/claude.ts`, used only by the assistant in `/help`. The name also appeared in the README, the deployment guide, `.env.example`, a comment and a test. The interface never named it.

**Whether it is needed.** No. Without a key, the assistant answers with written rules, and that is how the tests run it. With `ANTHROPIC_API_KEY`, the model writes the answers.

**What changed.** The instructions, the tools and their limits are now in `src/lib/support/assistant.ts`, without any provider. `src/lib/support/ai/` holds the interface and one adapter, the only file that imports the SDK. `SUPPORT_AI_PROVIDER=none` turns the service off even with a key.

**What stays, and why.** The SDK, its variable and the adapter. Removing them would take the feature away from a deployment that has the key set, and choosing another provider means another account, price and data agreement. [The deployment guide](deployment.md#connecting-a-language-model) says how to remove or replace it.

The adapter was tested with a simulated provider. No real request was made.

## Checks run

| Check | Before | After |
|---|---|---|
| Type check and lint | Pass | Pass |
| `npm test` | 78 | 97. Of the 14 new order and payment tests, 11 fail on the previous code, some of them because they use functions that did not exist |
| `npm run test:e2e` | 52 of 54 | 55 of 55 |
| Production build | Passes | Passes |

The end-to-end tests that failed at first did so now and then, not always: two clicked before the page's script had loaded, and one found the passkey problem above. After the fix, that one passed 40 times in a row.

The review environment can't reach Google Fonts, which the build downloads. The builds used a substitute font through Next.js's testing option, so the typography wasn't checked.

## Not verified

- **Wompi and Mercado Pago.** Signatures and notifications were tested against their documented format, not against the services. Test in their sandboxes before going live.
- **Vercel, Neon, Resend and Google sign-in.**
- **Legal texts** in the help topics, such as withdrawal periods and data protection.

## Decisions for the store

1. **AI provider:** keep the adapter, replace it or remove it. Before using one with real customers, someone with legal knowledge should review sending their messages abroad (Ley 1581 de 2012).
2. **Email verification.** It is off. Anyone can open an account with someone else's address and receive nothing in it, but could hold it before its owner arrives. Turn it on when email is ready.
3. **Refunds and chargebacks** that start at the provider don't change the order or the payout. The policy (who pays, and what if the seller was already paid) has to be decided first.
4. **How long to keep assistant conversations.** 90 days after the last message, by default. Someone with legal knowledge should confirm the period; `SUPPORT_RETENTION_DAYS` changes it.
5. **Mercado Pago retries.** A declined card cancels the order at once, even if the buyer is still on the payment page. A payment after that is refunded, not honoured.

`npm audit` reports 4 moderate advisories in dependencies whose fix needs an incompatible version. None are high or critical.
