import LocalTime from "@/components/LocalTime";
import SubscribeForm from "@/components/SubscribeForm";

/**
 * Shared minimal site footer with live local time and expanding
 * "Subscribe by Email" prompt. Used on `/` and top-level directory pages.
 */
export default function SiteFooter() {
  return (
    <footer className="mt-10 md:mt-14 before:content-[''] before:block before:h-px before:w-[3.125rem] before:bg-divider before:mb-6">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-ds-base text-muted tabular-nums">
        <p className="inline-flex items-center gap-1.5 text-muted text-ds-base tabular-nums">
          <LocalTime />
          {" · "}
        </p>
        <SubscribeForm
          variant="inline"
          label="Subscribe by Email"
          className="contents"
        />
      </div>
    </footer>
  );
}
