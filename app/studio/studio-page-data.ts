import { isAdminAuthenticated } from "@/lib/auth";
import { getAllAdminPosts, type WritingPost } from "@/lib/posts";

interface StudioPageData {
  authenticated: boolean;
  posts: WritingPost[];
  authError: string | null;
}

function getAdminAuthErrorMessage(error?: string): string | null {
  if (!error) return null;
  const normalized = error.toLowerCase();
  if (normalized === "access_denied" || normalized === "accessdenied") {
    return "That GitHub account is not authorized for this studio.";
  }
  if (normalized === "configuration" || normalized === "provider_not_found") {
    return "GitHub authentication is not configured yet.";
  }
  return "Unable to sign in with GitHub. Please try again.";
}

export async function loadStudioPageData(
  searchParams?: Promise<{ error?: string }>,
): Promise<StudioPageData> {
  const [authenticated, resolvedParams] = await Promise.all([
    isAdminAuthenticated(),
    searchParams ?? Promise.resolve({} as { error?: string }),
  ]);
  const posts = authenticated ? await getAllAdminPosts() : [];
  const authError = !authenticated
    ? getAdminAuthErrorMessage(resolvedParams.error)
    : null;

  return { authenticated, posts, authError };
}
