import { aiEnabled } from "./ai/config";
import { retentionDays } from "./retention-days";
import { SHIPPING_RATES } from "@/lib/commerce/quote";
import { formatMoney } from "@/lib/money";

export type Locale = "en" | "es";
export type PolicyId = "shipping" | "returns" | "protection" | "payments" | "notes" | "selling" | "privacy";
export type Policy = { id: PolicyId; title: string; paragraphs: string[] };

const cop = (minor: number, locale: Locale) => formatMoney(minor, "COP", locale);

/**
 * The store's help topics, in both languages. They are the help page, the
 * assistant's rule-based answers, and what the language model is told when one
 * is configured, so all three always say the same thing. The privacy topic says
 * whether messages go to an external service.
 */
export function policies(locale: Locale, externalAi = aiEnabled()): Policy[] {
  const n = retentionDays();
  const days = locale === "es" ? `${n} ${n === 1 ? "día" : "días"}` : `${n} ${n === 1 ? "day" : "days"}`;
  const r = SHIPPING_RATES;
  if (locale === "es") {
    return [
      {
        id: "shipping",
        title: "Envíos y tiempos de entrega",
        paragraphs: [
          "Cada vendedor despacha su propio paquete, así que un pedido con libros de varios vendedores llega en varios paquetes, cada uno con su fecha estimada.",
          "Los pedidos pagados antes de las 2 p. m. (hora de Bogotá) en día hábil salen ese día si el vendedor despacha en un día. El tránsito es de 1 día hábil dentro de la misma ciudad, 2 entre ciudades principales y hasta 4 al resto del país.",
          `El envío cuesta ${cop(r.sameCity, "es")} en la misma ciudad, ${cop(r.mainCities, "es")} entre ciudades principales y ${cop(r.national, "es")} al resto del país. Un paquete de ${cop(r.freeOver, "es")} o más de un mismo vendedor viaja gratis.`,
          "Cuando el vendedor despacha, ves la transportadora y el número de guía en el detalle del pedido, en Cuenta → Pedidos.",
        ],
      },
      {
        id: "returns",
        title: "Devoluciones",
        paragraphs: [
          "Tienes 5 días hábiles desde la entrega para retractarte de una compra (derecho de retracto, Ley 1480 de 2011). El libro debe volver en el mismo estado en que llegó; el envío de vuelta corre por tu cuenta y te devolvemos el valor pagado por el libro.",
          "Si el libro no llega o no es como se describió (otra edición, un estado peor que el anunciado, páginas faltantes), la protección al comprador te devuelve todo, envío incluido, y no tienes que pagar la devolución.",
          "Para pedir una devolución, escríbele a nuestro asistente o pide hablar con una persona, con el número de pedido a mano.",
        ],
      },
      {
        id: "protection",
        title: "Protección al comprador",
        paragraphs: [
          "Pagas a Entre líneas, no al vendedor. Le pagamos al vendedor solo después de que despacha, y si el libro no llega o no es como se describió, te devolvemos el dinero.",
          "Los vendedores se verifican antes de poder vender, y sus calificaciones son de compras reales.",
        ],
      },
      {
        id: "payments",
        title: "Pagos",
        paragraphs: [
          "Puedes pagar con tarjeta, PSE o Nequi a través de Wompi o Mercado Pago. Los precios están en pesos colombianos e incluyen impuestos.",
          "Al hacer el pedido apartamos los libros por 30 minutos. Si el pago no se completa en ese tiempo, el pedido se cancela y los libros vuelven a estar disponibles; no se te cobra nada.",
          "Las promociones no se suman: si un libro tiene varias, se aplica la que te da el mejor precio.",
        ],
      },
      {
        id: "notes",
        title: "Libros usados con notas",
        paragraphs: [
          "Algunos ejemplares usados traen las notas de quienes los leyeron antes. Puedes verlas antes de comprar, y cuando el ejemplar es tuyo puedes agregar las tuyas para quien lo lea después.",
          "Las notas públicas pasan por moderación. Las privadas solo las ves tú.",
        ],
      },
      {
        id: "selling",
        title: "Vender en Entre líneas",
        paragraphs: [
          "Librerías, editoriales y lectores pueden vender, nuevos o usados. Creas tu cuenta de vendedor en la sección Vender y, cuando la verificamos, publicas tus libros.",
          "Entre líneas se queda con una comisión de cada venta, sin contar el envío, y te paga unos días después de que despachas.",
        ],
      },
      {
        id: "privacy",
        title: "Privacidad",
        paragraphs: [
          "Tratamos tus datos según la Ley 1581 de 2012. Usamos tu dirección solo para entregar tus pedidos y no vendemos tus datos.",
          `Lo que le escribes al asistente se guarda para poder ayudarte y mejorar el servicio, y se borra ${days} después del último mensaje. Si pediste hablar con una persona, ese plazo empieza cuando te respondemos.`,
          ...(externalAi ? ["Las respuestas del asistente las escribe un servicio externo de inteligencia artificial. Ese servicio recibe tu mensaje, la conversación reciente y, si preguntas por un pedido, su número, sus libros y el estado del envío. No recibe tu nombre, tu correo, tu dirección ni datos de pago, salvo que los escribas en el chat."] : []),
        ],
      },
    ];
  }
  return [
    {
      id: "shipping",
      title: "Shipping and arrival times",
      paragraphs: [
        "Each seller ships their own package, so an order with books from several sellers arrives in several packages, each with its own arrival estimate.",
        "Orders paid before 2 pm Bogotá time on a business day leave that day when the seller ships within a day. Transit is 1 business day within the same city, 2 between main cities and up to 4 to the rest of the country.",
        `Shipping costs ${cop(r.sameCity, "en")} within the same city, ${cop(r.mainCities, "en")} between main cities and ${cop(r.national, "en")} to the rest of the country. A package of ${cop(r.freeOver, "en")} or more from one seller ships free.`,
        "Once the seller ships, the carrier and tracking number appear in the order details, under Account → Orders.",
      ],
    },
    {
      id: "returns",
      title: "Returns",
      paragraphs: [
        "You can withdraw from a purchase within 5 business days of delivery (the right of withdrawal in Colombian law, Ley 1480 de 2011). The book must come back in the condition it arrived in; you pay the return shipping and we refund what you paid for the book.",
        "If a book doesn't arrive or isn't as described (a different edition, worse condition than listed, missing pages), buyer protection refunds everything, shipping included, and the return costs you nothing.",
        "To ask for a return, write to our assistant or ask to talk to a person, with your order number at hand.",
      ],
    },
    {
      id: "protection",
      title: "Buyer protection",
      paragraphs: [
        "You pay Entre líneas, not the seller. We pay the seller only after they ship, and if the book doesn't arrive or isn't as described, you get your money back.",
        "Sellers are verified before they can sell, and their ratings come from real purchases.",
      ],
    },
    {
      id: "payments",
      title: "Payments",
      paragraphs: [
        "You can pay by card, PSE or Nequi through Wompi or Mercado Pago. Prices are in Colombian pesos and include taxes.",
        "When you place an order we hold the books for 30 minutes. If payment isn't completed in that time, the order is cancelled, the books go back on sale and you aren't charged.",
        "Promotions don't add up: when a book has several, you get the one with the best price.",
      ],
    },
    {
      id: "notes",
      title: "Used books with notes",
      paragraphs: [
        "Some used copies come with the notes of the readers who had them before. You can read them before you buy, and once the copy is yours you can add your own for the next reader.",
        "Public notes are moderated. Private notes are only visible to you.",
      ],
    },
    {
      id: "selling",
      title: "Selling on Entre líneas",
      paragraphs: [
        "Bookshops, publishers and readers can sell, new or used. Open a seller account under Sell and, once we verify it, list your books.",
        "Entre líneas keeps a commission on each sale, shipping excluded, and pays you a few days after you ship.",
      ],
    },
    {
      id: "privacy",
      title: "Privacy",
      paragraphs: [
        "We handle your data under Colombian law (Ley 1581 de 2012). We use your address only to deliver your orders and we don't sell your data.",
        `What you write to the assistant is kept so we can help you and improve the service, and deleted ${days} after the last message. If you asked for a person, that period starts when we answer you.`,
        ...(externalAi ? ["The assistant's replies are written by an external AI service. It receives your message, the recent conversation and, if you ask about an order, its number, its books and the shipping status. It doesn't receive your name, email, address or payment details unless you type them in the chat."] : []),
      ],
    },
  ];
}

export function policy(id: PolicyId, locale: Locale): Policy {
  return policies(locale).find((p) => p.id === id)!;
}

/** All policies as plain text, for the AI assistant's instructions. */
export function policiesText(locale: Locale): string {
  return policies(locale)
    .map((p) => `## ${p.title}\n${p.paragraphs.join("\n")}`)
    .join("\n\n");
}
