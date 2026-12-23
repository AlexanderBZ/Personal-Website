import { SITE_CONFIG } from "@/lib/site";

/**
 * Homepage contact line (`email`, `LinkedIn`, `GitHub`, and `X`) where `email`
 * opens the pre-filled `mailto:` link directly.
 */
export default function EmailPrompt() {
  return (
    <p>
      Want to chat? Shoot me an{" "}
      <a className="basic-link" href={SITE_CONFIG.links.mailto}>
        email
      </a>
      . I&apos;m also on{" "}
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
      , and{" "}
      <a
        className="basic-link"
        href={SITE_CONFIG.links.x}
        target="_blank"
        rel="noopener noreferrer"
      >
        X
      </a>
      .
    </p>
  );
}
