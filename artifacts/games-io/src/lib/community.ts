import {
  getSupabaseClient,
  type AppNotificationRow,
  type FeedbackPostRow,
  type FeedbackReplyRow,
} from "./supabase";

export type CommunityReply = Pick<
  FeedbackReplyRow,
  "id" | "author_name" | "body" | "created_at"
>;

export type CommunityPost = FeedbackPostRow & {
  replies: CommunityReply[];
};

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      "Feedback and notifications require a signed-in Supabase connection.",
    );
  }
  return client;
}

function validatePost(title: string, body: string): void {
  if (!title.trim() || title.trim().length > 160) {
    throw new Error("Post title must be between 1 and 160 characters.");
  }
  if (!body.trim() || body.trim().length > 8000) {
    throw new Error("Post details must be between 1 and 8,000 characters.");
  }
}

function validateReply(body: string): void {
  if (!body.trim() || body.trim().length > 4000) {
    throw new Error("Reply must be between 1 and 4,000 characters.");
  }
}

export async function listCommunityPosts(): Promise<CommunityPost[]> {
  const client = requireClient();
  const { data: posts, error: postError } = await client
    .from("feedback_posts")
    .select("*")
    .order("created_at", { ascending: false });
  if (postError) {
    throw new Error("Feedback posts could not be loaded.", {
      cause: postError,
    });
  }
  if (!posts?.length) return [];

  const { data: replies, error: replyError } = await client
    .from("feedback_replies")
    .select("*")
    .in(
      "post_id",
      posts.map((post) => post.id),
    )
    .order("created_at");
  if (replyError) {
    throw new Error("Feedback replies could not be loaded.", {
      cause: replyError,
    });
  }

  const repliesByPost = new Map<string, CommunityReply[]>();
  for (const reply of replies || []) {
    const current = repliesByPost.get(reply.post_id) || [];
    current.push({
      id: reply.id,
      author_name: reply.author_name,
      body: reply.body,
      created_at: reply.created_at,
    });
    repliesByPost.set(reply.post_id, current);
  }

  return posts.map((post) => ({
    ...post,
    replies: repliesByPost.get(post.id) || [],
  }));
}

export async function createCommunityPost(input: {
  postType: FeedbackPostRow["post_type"];
  title: string;
  body: string;
  gameSlug?: string;
  sectionTitle?: string;
}): Promise<FeedbackPostRow> {
  validatePost(input.title, input.body);
  if (input.postType === "edit_suggestion" && !input.gameSlug) {
    throw new Error("Choose an article before suggesting an edit.");
  }
  const { data, error } = await requireClient()
    .from("feedback_posts")
    .insert({
      post_type: input.postType,
      title: input.title.trim(),
      body: input.body.trim(),
      game_slug: input.gameSlug || null,
      section_title: input.sectionTitle?.trim() || null,
    })
    .select("*")
    .single();
  if (error) {
    throw new Error(
      "Your post could not be saved. Check the v2.4 Supabase migration and sign-in.",
      { cause: error },
    );
  }
  return data;
}

export async function replyToCommunityPost(
  postId: string,
  body: string,
): Promise<FeedbackReplyRow> {
  validateReply(body);
  const { data, error } = await requireClient()
    .from("feedback_replies")
    .insert({ post_id: postId, body: body.trim() })
    .select("*")
    .single();
  if (error) {
    throw new Error(
      "Only an admin can reply, and the reply could not be saved. Check the trusted catalog_admin claim.",
      { cause: error },
    );
  }
  return data;
}

export async function isCommunityAdmin(): Promise<boolean> {
  const { data, error } = await requireClient().rpc("is_catalog_admin");
  if (error) {
    throw new Error("Admin permissions could not be checked.", {
      cause: error,
    });
  }
  return data;
}

export async function listNotifications(): Promise<AppNotificationRow[]> {
  const { data, error } = await requireClient()
    .from("app_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    throw new Error(
      "Notifications could not be loaded. Check the v2.4 Supabase migration and admin claim.",
      { cause: error },
    );
  }
  return data || [];
}

export async function getUnreadNotificationCount(): Promise<number> {
  const { count, error } = await requireClient()
    .from("app_notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  if (error) {
    throw new Error("Unread notifications could not be checked.", {
      cause: error,
    });
  }
  return count || 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await requireClient()
    .from("app_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    throw new Error("Notification could not be marked as read.", {
      cause: error,
    });
  }
}
