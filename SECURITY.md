# Security policy

Entre líneas handles accounts, addresses and payments, so reports are welcome.

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository
([direct link](https://github.com/bfailach/entre-lineas/security/advisories/new)).

Include what you found, how to reproduce it, and what an attacker could do
with it. You should hear back within a week.

## Scope

- The live store at https://entre-lineas-blond-sigma.vercel.app and this code.
- Out of scope: the browse-only static demo on GitHub Pages, denial of service,
  and findings that need a compromised device or a malicious browser extension.

Payments run on the practice provider for now; no real card data reaches the
site at any point (buyers pay on the provider's hosted page).
