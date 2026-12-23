import { createTranslator } from "next-intl";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import { formatMoney } from "@/lib/money";

/** Payloads are stored in the outbox as JSON, so they hold only plain values. */
export type EmailPayloads = {
  order_confirmation: {
    name: string;
    orderNumber: string;
    totalMinor: number;
    currency: string;
    orderUrl: string;
    packages: { sellerName: string; etaFrom: string | null; etaTo: string | null; items: { title: string; qty: number }[] }[];
  };
  package_shipped: { name: string; orderNumber: string; sellerName: string; carrier: string; trackingNumber: string; orderUrl: string };
  order_cancelled: { name: string; orderNumber: string; reason: "expired" | "declined"; shopUrl: string };
  seller_new_order: { sellerName: string; orderNumber: string; itemCount: number; panelUrl: string };
  price_alert: { name: string; title: string; priceMinor: number; currency: string; condition: string; sellerName: string; bookUrl: string };
  seller_payout: { sellerName: string; netMinor: number; currency: string; orders: string[]; reference: string; panelUrl: string };
  /** Sent at once, never queued: the link carries a one-hour token that should not sit in the database. */
  password_reset: { name: string; url: string };
  /** Tells the owner about a change to how the account is protected. `phone` is masked. */
  security_notice: { name: string; kind: "password_changed" } | { name: string; kind: "phone_added"; phone: string };
};
export type EmailTemplate = keyof EmailPayloads;
export type RenderedEmail = { subject: string; html: string; text: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function dateRange(locale: string, from: string | null, to: string | null): string {
  if (!from || !to) return "";
  const f = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return `${f.format(new Date(from))} – ${f.format(new Date(to))}`;
}

/** Plain, high-contrast layout that reads well in any mail client and screen reader. */
function layout(locale: string, heading: string, bodyHtml: string, cta?: { href: string; label: string }) {
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.href)}" style="background:#1F3FA8;color:#F7F6F2;padding:12px 20px;text-decoration:none;display:inline-block">${esc(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html lang="${locale}"><body style="margin:0;background:#ECEAE4;font-family:'IBM Plex Mono',Menlo,Consolas,monospace;color:#2B2724">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#F7F6F2;border:1px solid #1F3FA8">
<p style="letter-spacing:.14em;text-transform:uppercase;font-size:12px;color:#1F3FA8;margin:0">Entre líneas</p>
<h1 style="font-size:22px;font-weight:500;margin:12px 0 16px">${esc(heading)}</h1>
${bodyHtml}${button}
</div></body></html>`;
}

export function renderEmail<T extends EmailTemplate>(template: T, locale: string, payload: EmailPayloads[T]): RenderedEmail {
  const loc = locale === "es" ? "es" : "en";
  const t = createTranslator({ locale: loc, messages: loc === "es" ? es : en, namespace: "Email" });

  switch (template) {
    case "order_confirmation": {
      const p = payload as EmailPayloads["order_confirmation"];
      const total = formatMoney(p.totalMinor, p.currency, loc);
      const pk = p.packages
        .map((x) => {
          const range = dateRange(loc, x.etaFrom, x.etaTo);
          const items = x.items.map((i) => `<li>${esc(i.title)} × ${i.qty}</li>`).join("");
          return `<p style="margin:16px 0 4px"><b>${esc(t("fromSeller", { seller: x.sellerName }))}</b>${range ? `<br>${esc(t("arrives", { range }))}` : ""}</p><ul style="margin:0;padding-left:20px">${items}</ul>`;
        })
        .join("");
      const subject = t("confirmationSubject", { number: p.orderNumber });
      const lead = t("confirmationLead", { name: p.name, total });
      const text = [lead, "", ...p.packages.flatMap((x) => [t("fromSeller", { seller: x.sellerName }), ...x.items.map((i) => `- ${i.title} x ${i.qty}`), dateRange(loc, x.etaFrom, x.etaTo)]), "", p.orderUrl].join("\n");
      return { subject, html: layout(loc, t("confirmationHeading"), `<p>${esc(lead)}</p>${pk}`, { href: p.orderUrl, label: t("viewOrder") }), text };
    }
    case "package_shipped": {
      const p = payload as EmailPayloads["package_shipped"];
      const lead = t("shippedLead", { name: p.name, seller: p.sellerName, carrier: p.carrier, tracking: p.trackingNumber });
      return {
        subject: t("shippedSubject", { number: p.orderNumber }),
        html: layout(loc, t("shippedHeading"), `<p>${esc(lead)}</p>`, { href: p.orderUrl, label: t("viewOrder") }),
        text: `${lead}\n\n${p.orderUrl}`,
      };
    }
    case "order_cancelled": {
      const p = payload as EmailPayloads["order_cancelled"];
      const lead = p.reason === "expired" ? t("cancelledExpired", { name: p.name }) : t("cancelledDeclined", { name: p.name });
      return {
        subject: t("cancelledSubject", { number: p.orderNumber }),
        html: layout(loc, t("cancelledHeading"), `<p>${esc(lead)}</p>`, { href: p.shopUrl, label: t("backToShop") }),
        text: `${lead}\n\n${p.shopUrl}`,
      };
    }
    case "seller_new_order": {
      const p = payload as EmailPayloads["seller_new_order"];
      const lead = t("sellerLead", { seller: p.sellerName, count: p.itemCount, number: p.orderNumber });
      return {
        subject: t("sellerSubject", { number: p.orderNumber }),
        html: layout(loc, t("sellerHeading"), `<p>${esc(lead)}</p>`, { href: p.panelUrl, label: t("openPanel") }),
        text: `${lead}\n\n${p.panelUrl}`,
      };
    }
    case "seller_payout": {
      const p = payload as EmailPayloads["seller_payout"];
      const amount = formatMoney(p.netMinor, p.currency, loc);
      const lead = t("payoutLead", { seller: p.sellerName, amount, count: p.orders.length, reference: p.reference });
      const list = p.orders.map((n) => `<li>${esc(n)}</li>`).join("");
      return {
        subject: t("payoutSubject", { amount }),
        html: layout(loc, t("payoutHeading"), `<p>${esc(lead)}</p><ul>${list}</ul>`, { href: p.panelUrl, label: t("openPanel") }),
        text: `${lead}\n\n${p.orders.join("\n")}\n\n${p.panelUrl}`,
      };
    }
    case "price_alert": {
      const p = payload as EmailPayloads["price_alert"];
      const tc = createTranslator({ locale: loc, messages: loc === "es" ? es : en, namespace: "Condition" });
      const price = formatMoney(p.priceMinor, p.currency, loc);
      const condition = tc.has(p.condition as "new") ? tc(p.condition as "new") : p.condition;
      const lead = t("alertLead", { name: p.name, title: p.title, price, condition, seller: p.sellerName });
      return {
        subject: t("alertSubject", { title: p.title, price }),
        html: layout(loc, t("alertHeading"), `<p>${esc(lead)}</p><p style="font-size:12px">${esc(t("alertFooter"))}</p>`, { href: p.bookUrl, label: t("seeBook") }),
        text: `${lead}\n\n${p.bookUrl}\n\n${t("alertFooter")}`,
      };
    }
    case "password_reset": {
      const p = payload as EmailPayloads["password_reset"];
      const lead = t("resetLead", { name: p.name });
      return {
        subject: t("resetSubject"),
        html: layout(loc, t("resetHeading"), `<p>${esc(lead)}</p><p style="font-size:12px">${esc(t("resetFooter"))}</p>`, { href: p.url, label: t("resetButton") }),
        text: `${lead}\n\n${p.url}\n\n${t("resetFooter")}`,
      };
    }
    case "security_notice": {
      const p = payload as EmailPayloads["security_notice"];
      const lead = p.kind === "phone_added" ? t("phoneAddedLead", { name: p.name, phone: p.phone }) : t("passwordChangedLead", { name: p.name });
      const heading = p.kind === "phone_added" ? t("phoneAddedHeading") : t("passwordChangedHeading");
      return {
        subject: heading,
        html: layout(loc, heading, `<p>${esc(lead)}</p><p style="font-size:12px">${esc(t("securityFooter"))}</p>`),
        text: `${lead}\n\n${t("securityFooter")}`,
      };
    }
  }
  throw new Error(`Unknown email template ${String(template)}`);
}
