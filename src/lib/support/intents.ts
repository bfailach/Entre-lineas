import { foldText } from "@/lib/text";
import type { PolicyId } from "./policies";

export type Intent =
  | { kind: "order"; number: string | null }
  | { kind: "policy"; id: PolicyId }
  | { kind: "recommend"; about: string | null }
  | { kind: "find"; query: string }
  | { kind: "human" }
  | { kind: "greeting" }
  | { kind: "thanks" }
  | { kind: "unknown" };

const ORDER_NUMBER = /\bEL-\d{6}-[A-Z0-9]{4,8}\b/i;

/* Folded keywords, English and Spanish. Order matters: the first match wins. */
const RULES: [Intent["kind"] | PolicyId, RegExp][] = [
  ["human", /\b(human|person|agent|someone|real person|persona|humano|asesor|alguien|operador)\b/],
  ["returns", /\b(return|returns|refund|withdraw|devol\w*|reembols\w*|retract\w*|cambiar|cambio)\b/],
  ["order", /\b(my order|order status|where is|where's|track\w*|package|arriv\w*|deliver\w*|mi pedido|pedido|orden|donde esta|rastre\w*|guia|paquete|llega\w*|entrega\w*)\b/],
  ["shipping", /\b(shipping|ship|postage|envio|envios|despach\w*|domicilio|flete)\b/],
  ["payments", /\b(pay|payment|card|pse|nequi|charged|charge|pago|pagar|tarjeta|cobr\w*|factura)\b/],
  ["protection", /\b(protection|scam|fraud|safe|trust|proteccion|estafa|seguro|confia\w*)\b/],
  ["notes", /\b(notes?|marginalia|annotat\w*|notas?|anotacion\w*|subrayad\w*)\b/],
  ["selling", /\b(sell|seller|list my|vender|vendedor|publicar mis)\b/],
  ["privacy", /\b(privacy|personal data|my data|privacidad|datos personales|mis datos|habeas)\b/],
  ["recommend", /\b(recommend\w*|suggest\w*|something to read|what should i read|gift|recomiend\w*|recomendar|recomendacion\w*|suger\w*|que leo|que leer|regalo)\b/],
  ["find", /\b(do you have|looking for|find|search|is there|tienen|tienes|busco|buscar|hay)\b/],
  ["thanks", /\b(thanks|thank you|gracias|listo|perfecto)\b/],
  ["greeting", /^(hi|hello|hey|hola|buenas|buenos dias|buenas tardes|buenas noches)\b/],
];

const POLICY_IDS = new Set<string>(["shipping", "returns", "protection", "payments", "notes", "selling", "privacy"]);

/** What a support message is about, for the assistant that runs without an AI key. */
export function detectIntent(text: string): Intent {
  const number = text.match(ORDER_NUMBER)?.[0].toUpperCase() ?? null;
  const f = foldText(text);
  for (const [kind, re] of RULES) {
    if (!re.test(f)) continue;
    if (kind === "order") return { kind: "order", number };
    if (POLICY_IDS.has(kind)) return { kind: "policy", id: kind as PolicyId };
    if (kind === "recommend") return { kind: "recommend", about: topicAfter(f, re) };
    if (kind === "find") {
      const query = topicAfter(f, re);
      return query ? { kind: "find", query } : { kind: "unknown" };
    }
    return { kind } as Intent;
  }
  if (number) return { kind: "order", number };
  return { kind: "unknown" };
}

const FILLER = /^(me|us|for me|a|an|the|some|any|book|books|libro|libros|un|una|unos|algo|algun|alguno|el|la|los|las|de|del|por|sobre|about|like|como|called|titulado|llamado|to|para)\b\s*/;

/** The words after the trigger: "do you have Salitre?" -> "salitre". */
function topicAfter(folded: string, trigger: RegExp): string | null {
  const m = folded.match(trigger);
  if (!m || m.index === undefined) return null;
  let rest = folded.slice(m.index + m[0].length).replace(/[?!.¿¡,;:"']/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 6; i++) {
    const next = rest.replace(FILLER, "");
    if (next === rest) break;
    rest = next;
  }
  return rest.length >= 2 ? rest.slice(0, 80) : null;
}
