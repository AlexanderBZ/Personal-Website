import { notFound, redirect } from "next/navigation";
import StudioAdmin from "@/components/studio/StudioAdmin";
import { loadStudioPageData } from "../studio-page-data";

export default async function StudioEditArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ error?: string }>;
}) {
  const [{ id }, { authenticated, posts, authError }] = await Promise.all([
    params,
    loadStudioPageData(searchParams),
  ]);

  if (authenticated) {
    const exactMatch = posts.find((post) => post.id === id);
    if (!exactMatch) {
      const renamedMatch = posts.find((post) =>
        post.previousIds?.includes(id),
      );
      if (renamedMatch) {
        redirect(`/studio/${encodeURIComponent(renamedMatch.id)}`);
      }
      notFound();
    }
  }

  return (
    <StudioAdmin
      initialView="editor"
      initialPostId={id}
      initialAuthenticated={authenticated}
      initialPosts={posts}
      initialAuthError={authError}
    />
  );
}
