import { investments } from "@/lib/portfolio";
import { getAllPosts } from "@/lib/posts";
import { getPostUrl, SITE_CONFIG } from "@/lib/site";

export async function GET() {
  const posts = await getAllPosts();

  const sections: string[] = [
    `# ${SITE_CONFIG.name}`,
    "",
    `> ${SITE_CONFIG.description}`,
    "",
    "## About",
    "",
    `- Role: Angel Investor & Infra Product Manager at Salesforce`,
    `- Location: ${SITE_CONFIG.location}`,
    `- Focus: I work on new ideas at the frontier of AI, turn them into infra products people love, and help ambitious technical founders along the way.`,
    `- When reaching out, Alexander asks founders to share:`,
    ...SITE_CONFIG.contactPrompts.map((prompt) => `  - ${prompt}`),
    "",
    "## Background",
    "",
    `- Salesforce (Associate Product Manager): Agent Fabric (offline and online evals for agents); previously Agentforce (Skills, Artifacts, Agentforce Grid, long-running agents) and Customer Service AI (customer service agents and voice AI).`,
    `- McKelvey Fellowship (Founder, Board Member & Former President): Startup fellowship at Washington University in St. Louis, grown from 0 to 60+ active members.`,
    `- Previously: Product Manager intern at Apple (Cross-App Apple Intelligence), Product & Engineering Lead at Interlock Studios (scaled an app from 0 to ~$50K MRR in 9 months), and 8VC Fellow.`,
    `- Education: Washington University in St. Louis.`,
    "",
    "## Pages",
    "",
    `- [Home](${SITE_CONFIG.url}): Bio, focus, and recent writing.`,
    `- [Portfolio](${SITE_CONFIG.url}/portfolio): Angel investments and portfolio companies.`,
    `- [Writing](${SITE_CONFIG.url}/writing): Essays and notes.`,
  ];

  if (investments.length > 0) {
    sections.push("", "## Portfolio", "");
    for (const investment of investments) {
      const label = investment.href
        ? `[${investment.name}](${investment.href})`
        : investment.name;
      const details = investment.note
        ? `${investment.description} — ${investment.note}`
        : investment.description;
      sections.push(`- ${label}: ${details}`);
    }
  }

  if (posts.length > 0) {
    sections.push("", "## Writing", "");
    for (const post of posts) {
      const postUrl = getPostUrl(post.id);
      const summary = post.summary.trim();
      sections.push(
        summary
          ? `- [${post.title}](${postUrl}) (${post.date}): ${summary}`
          : `- [${post.title}](${postUrl}) (${post.date})`,
      );
    }
  }

  sections.push(
    "",
    "## Contact",
    "",
    `- Email: ${SITE_CONFIG.links.email}`,
    `- LinkedIn: ${SITE_CONFIG.links.linkedin}`,
    `- GitHub: ${SITE_CONFIG.links.github}`,
    `- X: ${SITE_CONFIG.links.x}`,
    "",
  );

  return new Response(sections.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // Keep the edge cache short so `revalidatePath("/llms.txt")` on publish
      // takes effect quickly instead of serving a stale summary.
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
