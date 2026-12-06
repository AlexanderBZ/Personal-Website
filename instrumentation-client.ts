import { initBotId } from "botid/client/core";
import { initPostHogDeferred } from "@/lib/posthog-client";

initBotId({
  protect: [{ path: "/api/subscribe", method: "POST" }],
});

initPostHogDeferred();
