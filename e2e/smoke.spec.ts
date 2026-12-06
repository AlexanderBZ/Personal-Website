import { expect, test } from "@playwright/test";

const ROUTES = [
  { path: "/", heading: /Alexander Zwerner/i },
  { path: "/portfolio", heading: /Portfolio/i },
  { path: "/writing", heading: /Writing/i },
  { path: "/studio", heading: /freewrite/i },
];

for (const route of ROUTES) {
  test(`${route.path} renders without console or page errors`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    const response = await page.goto(route.path, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      route.heading,
    );
    expect(errors).toEqual([]);
  });
}

test("/studio shows GitHub sign-in gate when unauthenticated", async ({
  page,
}) => {
  await page.goto("/studio", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("button", { name: "Continue with GitHub" }),
  ).toBeVisible();
});
