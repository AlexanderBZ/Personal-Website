import { SITE_CONFIG } from "@/lib/site";

/**
 * Homepage contact line (`LinkedIn`, `GitHub`, `X`, or `email`) where `email`
 * opens the pre-filled `mailto:` link directly.
 */
export default function EmailPrompt() {
  return (
    <p>
      Want to chat or looking for help? Find me on{" "}
      <a
        className="basic-link"
        href={SITE_CONFIG.links.linkedin}
        target="_blank"
        rel="noopener noreferrer"
      >
        LinkedIn
      </a>
      ,{" "}
      <a
        className="basic-link"
        href={SITE_CONFIG.links.github}
        target="_blank"
        rel="noopener noreferrer"
      >
        GitHub
      </a>
      ,{" "}
      <a
        className="basic-link"
        href={SITE_CONFIG.links.x}
        target="_blank"
        rel="noopener noreferrer"
      >
        X
      </a>
      , or{" "}
      <a className="basic-link" href={SITE_CONFIG.links.mailto}>
        email
      </a>
      .
    </p>
  );
}
