import LocalTime from "@/components/LocalTime";
import SubscribeForm from "@/components/SubscribeForm";

/**
 * Shared minimal site footer with live local time and expanding
 * "Subscribe by Email" prompt. Used on index pages (`/` and `/writing`).
 */
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-row">
        <p>
          <LocalTime />
          <span aria-hidden="true"> · </span>
        </p>
        <SubscribeForm
          variant="inline"
          label="Subscribe by Email"
          className="site-footer-subscribe"
        />
      </div>
    </footer>
  );
}
