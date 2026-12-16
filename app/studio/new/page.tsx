import StudioAdmin from "@/components/StudioAdmin";
import { loadStudioPageData } from "../studio-page-data";

export default async function StudioNewArticlePage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
} = {}) {
  const { authenticated, posts, authError } =
    await loadStudioPageData(searchParams);

  return (
    <StudioAdmin
      initialView="new"
      initialAuthenticated={authenticated}
      initialPosts={posts}
      initialAuthError={authError}
    />
  );
}
