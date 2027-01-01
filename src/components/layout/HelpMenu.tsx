import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Disclosure } from "./Disclosure";
import { HELP_LINKS } from "./help-links";
import { Icon } from "./icons";

/** Customer service in the blue bar. */
export function HelpMenu() {
  const t = useTranslations("HelpMenu");
  return (
    <Disclosure
      summary={<><Icon name="help" size={18} />{t("title")}<Icon name="chevron" size={14} className="group-open:rotate-180" /></>}
      summaryClassName="flex items-center gap-2 px-3 py-2.5 text-paper hover:text-sky group-open:bg-paper group-open:text-ink-blue group-open:hover:text-ink-blue"
      panelClassName="right-0 mt-0 w-[22rem] p-3.5 text-sm normal-case tracking-normal"
    >
      <ul>
        {HELP_LINKS.map((l) => (
          <li key={l.key}>
            <Link href={l.href} className="flex min-h-14 items-center gap-3.5 border-b border-ink-blue/15 px-2.5 py-1.5 no-underline hover:bg-sky">
              <Icon name={l.icon} size={24} />
              <span>
                <b className="block font-semibold">{t(l.key)}</b>
                <span className="text-[0.8125rem] text-ink">{t(`${l.key}Hint`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/help" className="mt-3 flex items-center gap-3.5 bg-butter p-3.5 text-deep no-underline hover:text-deep hover:underline">
        <Icon name="chat" size={26} />
        <span>
          <b className="block font-semibold">{t("assistant")}</b>
          <span className="text-[0.8125rem]">{t("assistantHint")}</span>
        </span>
      </Link>
    </Disclosure>
  );
}
