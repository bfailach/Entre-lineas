import type { IconName } from "./icons";

/** Customer service in the header and the phone menu. `key` names its texts in "HelpMenu". */
export const HELP_LINKS = [
  { key: "orders", icon: "box", href: "/account/orders" },
  { key: "shipping", icon: "truck", href: "/help#shipping" },
  { key: "returns", icon: "back", href: "/help#returns" },
  { key: "protection", icon: "shield", href: "/help#protection" },
] as const satisfies { key: string; icon: IconName; href: string }[];
