"use client";

import { useState } from "react";
import { SITE_CONFIG } from "@/lib/site";

/**
 * Inline "email" trigger on the homepage that smoothly expands the
 * 3-question prompt drawer with a pre-filled `mailto:` action.
 */
export default function EmailPrompt() {
  const [open, setOpen] = useState(false);

  return (
    <>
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
        <button
          className="basic-link"
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          email
        </button>
        .
      </p>

      <div className="prompt-wrap" data-open={open || undefined}>
        <div>
          <div className="prompt-box">
            <span>If you write, tell me:</span>
            <ol>
              {SITE_CONFIG.contactPrompts.map((prompt) => (
                <li key={prompt}>{prompt}</li>
              ))}
            </ol>
            <a className="pill-btn" href={SITE_CONFIG.links.mailto}>
              Open email &rarr;
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
