import StudioAdmin from "@/components/studio/StudioAdmin";
import { loadStudioPageData } from "./studio-page-data";

export { metadata } from "./layout";

export default async function StudioPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
} = {}) {
  const { authenticated, posts, authError } =
    await loadStudioPageData(searchParams);

  return (
    <StudioAdmin
      initialView="list"
      initialAuthenticated={authenticated}
      initialPosts={posts}
      initialAuthError={authError}
    />
  );
}
