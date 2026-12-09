"use client";

import { useEffect } from "react";
import { captureClientException } from "@/lib/posthog-client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureClientException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <div className="site-container">
          <main>
            <article className="article">
              <header>
                <h1>Something went wrong</h1>
              </header>
              <p>An unexpected error occurred.</p>
              <p>
                <button
                  type="button"
                  onClick={() => reset()}
                  className="basic-link"
                >
                  Try again
                </button>
              </p>
            </article>
          </main>
        </div>
      </body>
    </html>
  );
}
