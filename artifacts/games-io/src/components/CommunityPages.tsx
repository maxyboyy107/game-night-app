import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Bell, MessageSquare, Pencil, Send } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useAppAuth } from "../contexts/AppAuthContext";
import { getArticleSections } from "./ArticleMarkdown";
import {
  createCommunityPost,
  getUnreadNotificationCount,
  isCommunityAdmin,
  listCommunityPosts,
  listNotifications,
  markNotificationRead,
  replyToCommunityPost,
  type CommunityPost,
} from "../lib/community";
import type { AppNotificationRow } from "../lib/supabase";

function PageMessage({
  children,
  error = false,
}: {
  children: string;
  error?: boolean;
}) {
  return (
    <p
      className={`rounded-xl border p-3 text-sm ${error ? "border-[#ff9b90]/20 bg-[#ff9b90]/[0.06] text-[#ffb5ac]" : "border-[#42d1b1]/20 bg-[#42d1b1]/[0.06] text-[#42d1b1]"}`}
      role={error ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

export function FeedbackPage() {
  const { user, isLoaded } = useAppAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyPostId, setBusyPostId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const focusedPostId = new URLSearchParams(window.location.search).get("post");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextPosts, admin] = await Promise.all([
        listCommunityPosts(),
        isCommunityAdmin(),
      ]);
      setPosts(nextPosts);
      setIsAdmin(admin);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Feedback could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLoaded && user) void refresh();
    else if (isLoaded) setLoading(false);
  }, [isLoaded, refresh, user]);

  const submitPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await createCommunityPost({
        postType: "feedback",
        title,
        body,
      });
      setTitle("");
      setBody("");
      setNotice("Feedback posted. Game Night admins have been notified.");
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Feedback could not be posted.",
      );
    }
  };

  const submitReply = async (
    event: FormEvent<HTMLFormElement>,
    post: CommunityPost,
  ) => {
    event.preventDefault();
    setBusyPostId(post.id);
    setError("");
    setNotice("");
    try {
      await replyToCommunityPost(post.id, replyDrafts[post.id] || "");
      setReplyDrafts((current) => ({ ...current, [post.id]: "" }));
      setNotice("Admin reply posted. The author has been notified.");
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "The reply could not be posted.",
      );
    } finally {
      setBusyPostId("");
    }
  };

  if (!isLoaded || loading && !user) {
    return (
      <section
        className="mx-auto max-w-3xl px-5 py-20 text-center text-sm text-[#898997]"
        role="status"
      >
        Loading feedback…
      </section>
    );
  }
  if (!user) {
    return (
      <section
        className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center"
        data-testid="page-feedback-sign-in"
      >
        <MessageSquare className="text-[#42d1b1]" size={28} />
        <h1 className="mt-5 text-3xl font-semibold">Feedback board</h1>
        <p className="mt-3 text-sm text-[#898997]">
          Sign in to read posts or report a bug and suggest improvements.
        </p>
        <Link
          href="/sign-in"
          className="mt-6 rounded-xl bg-[#f9be4b] px-5 py-3 text-sm font-bold text-[#171821]"
        >
          Sign in
        </Link>
      </section>
    );
  }

  return (
    <section
      className="page-enter mx-auto max-w-[980px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14"
      data-testid="page-feedback"
    >
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#42d1b1]/10 text-[#42d1b1]">
          <MessageSquare size={22} />
        </span>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#42d1b1]">
            Notes from the table
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-0.07em]">
            Feedback board
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#a2a2ae]">
            Report bugs, missing rules, or ideas. Admins can reply, and you’ll
            get a notification when they do.
          </p>
        </div>
      </div>

      <form
        onSubmit={(event) => void submitPost(event)}
        className="mt-8 rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6"
        data-testid="form-feedback-post"
      >
        <h2 className="text-lg font-semibold">Start a post</h2>
        <label className="mt-4 block text-xs font-semibold text-[#898997]">
          Title
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={160}
            required
            className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-[#12131a] px-3 text-sm text-[#f7f0e4] outline-none focus:border-[#42d1b1]/50"
            data-testid="input-feedback-title"
          />
        </label>
        <label className="mt-3 block text-xs font-semibold text-[#898997]">
          Details
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={8000}
            required
            rows={4}
            placeholder="What happened, or what would you like to see?"
            className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-[#12131a] px-3 py-2.5 text-sm leading-6 text-[#f7f0e4] outline-none placeholder:text-[#777984] focus:border-[#42d1b1]/50"
            data-testid="input-feedback-body"
          />
        </label>
        <button
          type="submit"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#42d1b1] px-4 py-2.5 text-sm font-bold text-[#101918]"
          data-testid="button-submit-feedback"
        >
          <Send size={14} /> Post feedback
        </button>
      </form>

      {error ? <div className="mt-4"><PageMessage error>{error}</PageMessage></div> : null}
      {notice ? <div className="mt-4"><PageMessage>{notice}</PageMessage></div> : null}

      <div className="mt-9 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#777984]">
            Community notes
          </p>
          <h2 className="mt-1 text-2xl font-semibold">Recent posts</h2>
        </div>
        {isAdmin ? (
          <span className="rounded-full bg-[#f9be4b]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#f9be4b]">
            Admin replies enabled
          </span>
        ) : null}
      </div>
      {loading ? (
        <p className="mt-5 text-sm text-[#898997]" role="status">
          Refreshing posts…
        </p>
      ) : posts.length ? (
        <div className="mt-4 space-y-4">
          {posts.map((post) => (
            <article
              key={post.id}
              id={`feedback-post-${post.id}`}
              className={`rounded-2xl border bg-[#171821]/75 p-5 sm:p-6 ${focusedPostId === post.id ? "border-[#f9be4b]/50" : "border-white/[0.09]"}`}
              data-testid={`card-feedback-post-${post.id}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#42d1b1]">
                  {post.post_type === "edit_suggestion"
                    ? `Suggested edit${post.section_title ? ` · ${post.section_title}` : ""}`
                    : "Feedback"}
                </span>
                <time className="text-[10px] text-[#777984]">
                  {new Date(post.created_at).toLocaleString()}
                </time>
              </div>
              <h3 className="mt-3 text-lg font-semibold">{post.title}</h3>
              <p className="mt-1 text-xs text-[#898997]">
                {post.author_name}
                {post.game_slug ? ` · ${post.game_slug}` : ""}
              </p>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[#c2c0c0]">
                {post.body}
              </p>
              {post.replies.length ? (
                <div className="mt-5 space-y-2 border-l-2 border-[#42d1b1]/30 pl-4">
                  {post.replies.map((reply) => (
                    <div
                      key={reply.id}
                      className="rounded-xl bg-[#12201e]/40 p-3"
                      data-testid={`row-feedback-reply-${reply.id}`}
                    >
                      <p className="text-xs font-semibold text-[#42d1b1]">
                        {reply.author_name} ·{" "}
                        {new Date(reply.created_at).toLocaleString()}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#c2c0c0]">
                        {reply.body}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
              {isAdmin ? (
                <form
                  onSubmit={(event) => void submitReply(event, post)}
                  className="mt-4 flex flex-col gap-2 sm:flex-row"
                >
                  <textarea
                    value={replyDrafts[post.id] || ""}
                    onChange={(event) =>
                      setReplyDrafts((current) => ({
                        ...current,
                        [post.id]: event.target.value,
                      }))
                    }
                    maxLength={4000}
                    rows={2}
                    required
                    placeholder="Write an admin reply…"
                    className="min-h-12 flex-1 resize-y rounded-xl border border-white/10 bg-[#12131a] px-3 py-2 text-sm text-[#f7f0e4] outline-none focus:border-[#42d1b1]/50"
                    data-testid={`input-feedback-reply-${post.id}`}
                  />
                  <button
                    type="submit"
                    disabled={busyPostId === post.id}
                    className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-[#42d1b1]/30 px-4 py-3 text-xs font-bold text-[#42d1b1] disabled:opacity-50"
                    data-testid={`button-submit-feedback-reply-${post.id}`}
                  >
                    <Send size={13} /> Reply
                  </button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-[#898997]">
          No posts yet. Start the conversation with a bug report or idea.
        </p>
      )}
    </section>
  );
}

export function NotificationsPage() {
  const { user, isLoaded } = useAppAuth();
  const [notifications, setNotifications] = useState<AppNotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      setNotifications(await listNotifications());
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Notifications could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLoaded && user) {
      void refresh();
      const timer = window.setInterval(() => void refresh(), 60_000);
      return () => window.clearInterval(timer);
    }
    if (isLoaded) setLoading(false);
    return undefined;
  }, [isLoaded, refresh, user]);

  const openNotification = async (notification: AppNotificationRow) => {
    if (!notification.read_at) {
      try {
        await markNotificationRead(notification.id);
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id
              ? { ...item, read_at: new Date().toISOString() }
              : item,
          ),
        );
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Notification could not be marked as read.",
        );
      }
    }
  };

  if (!isLoaded || loading && !user) {
    return (
      <section
        className="mx-auto max-w-3xl px-5 py-20 text-center text-sm text-[#898997]"
        role="status"
      >
        Loading notifications…
      </section>
    );
  }
  if (!user) {
    return (
      <section className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <Bell className="text-[#f9be4b]" size={28} />
        <h1 className="mt-5 text-3xl font-semibold">Notifications</h1>
        <p className="mt-3 text-sm text-[#898997]">
          Sign in to see admin updates and replies to your posts.
        </p>
        <Link
          href="/sign-in"
          className="mt-6 rounded-xl bg-[#f9be4b] px-5 py-3 text-sm font-bold text-[#171821]"
        >
          Sign in
        </Link>
      </section>
    );
  }

  return (
    <section
      className="page-enter mx-auto max-w-[900px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14"
      data-testid="page-notifications"
    >
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f9be4b]">
        Updates
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-[-0.07em]">
        Notifications
      </h1>
      <p className="mt-2 text-sm text-[#898997]">
        Admins see new feedback and edit suggestions. Authors see replies.
      </p>
      {error ? <div className="mt-5"><PageMessage error>{error}</PageMessage></div> : null}
      {loading ? (
        <p className="mt-6 text-sm text-[#898997]" role="status">
          Refreshing notifications…
        </p>
      ) : notifications.length ? (
        <ul className="mt-6 space-y-2">
          {notifications.map((notification) => (
            <li
              key={notification.id}
              className={`rounded-2xl border p-4 ${notification.read_at ? "border-white/[0.07] bg-[#171821]/45" : "border-[#f9be4b]/25 bg-[#302718]/20"}`}
            >
              <Link
                href={notification.href}
                onClick={() => void openNotification(notification)}
                className="flex items-start gap-3"
                data-testid={`link-notification-${notification.id}`}
              >
                <Bell
                  size={16}
                  className={`mt-0.5 shrink-0 ${notification.read_at ? "text-[#777984]" : "text-[#f9be4b]"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#f7f0e4]">
                    {notification.message}
                  </span>
                  <time className="mt-1 block text-[10px] text-[#777984]">
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </span>
                {!notification.read_at ? (
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#f9be4b]" />
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-[#898997]">
          You’re all caught up.
        </p>
      )}
    </section>
  );
}

export function NotificationBell() {
  const { user, isLoaded } = useAppAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!user || !isLoaded) {
      setUnreadCount(0);
      setUnavailable(false);
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        const count = await getUnreadNotificationCount();
        if (active) {
          setUnreadCount(count);
          setUnavailable(false);
        }
      } catch (cause) {
        console.error("Notification count could not be loaded.", cause);
        if (active) setUnavailable(true);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isLoaded, user]);

  if (!user) return null;
  return (
    <Link
      href="/notifications"
      className="relative grid h-9 w-9 place-items-center rounded-lg text-[#a2a2ae] hover:bg-white/[0.07] hover:text-[#f9be4b]"
      aria-label={
        unavailable
          ? "Notifications unavailable"
          : `Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`
      }
      data-testid="link-notifications"
    >
      <Bell size={16} />
      {unreadCount > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#ff9b90] px-1 text-[9px] font-bold text-[#171821]">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      ) : unavailable ? (
        <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-[#ff9b90]" />
      ) : null}
    </Link>
  );
}

export function SuggestEditButton({
  gameSlug,
  gameTitle,
  articleMarkdown,
  signedIn,
}: {
  gameSlug: string;
  gameTitle: string;
  articleMarkdown: string;
  signedIn: boolean;
}) {
  const [, setLocation] = useLocation();
  const sections = getArticleSections(articleMarkdown);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(`Suggested edit: ${gameTitle}`);
  const [body, setBody] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const section = sections.find((item) => item.id === sectionId);
      await createCommunityPost({
        postType: "edit_suggestion",
        title,
        body,
        gameSlug,
        sectionTitle: section?.title,
      });
      setOpen(false);
      setBody("");
      setNotice("Suggestion sent. Admins have been notified.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Your edit suggestion could not be sent.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!signedIn) {
            setLocation("/sign-in");
            return;
          }
          setOpen(true);
          setError("");
        }}
        className="pressable inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-[#a2a2ae] hover:border-[#42d1b1]/40 hover:text-[#42d1b1]"
        data-testid={`button-suggest-edit-${gameSlug}`}
      >
        <Pencil size={14} /> Suggest an Edit
      </button>
      {notice ? (
        <p
          className="no-print mt-2 text-xs text-[#42d1b1]"
          role="status"
          data-testid="status-suggest-edit"
        >
          {notice}
        </p>
      ) : null}
      {open ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#090a0e]/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="suggest-edit-title"
          data-testid="dialog-suggest-edit"
        >
          <form
            onSubmit={(event) => void submit(event)}
            className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#171821] p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">
                  Help improve the guide
                </p>
                <h2
                  id="suggest-edit-title"
                  className="mt-2 text-2xl font-semibold"
                >
                  Suggest an edit
                </h2>
                <p className="mt-1 text-sm text-[#898997]">{gameTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-[#898997] hover:bg-white/[0.06]"
                aria-label="Close suggestion form"
                data-testid="button-close-suggest-edit"
              >
                Close
              </button>
            </div>
            <label className="mt-5 block text-xs font-semibold text-[#898997]">
              Summary
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={160}
                required
                className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-[#12131a] px-3 text-sm text-[#f7f0e4] outline-none focus:border-[#42d1b1]/50"
                data-testid="input-suggest-edit-title"
              />
            </label>
            {sections.length ? (
              <label className="mt-3 block text-xs font-semibold text-[#898997]">
                Article section (optional)
                <select
                  value={sectionId}
                  onChange={(event) => setSectionId(event.target.value)}
                  className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-[#12131a] px-3 text-sm text-[#f7f0e4] outline-none focus:border-[#42d1b1]/50"
                  data-testid="select-suggest-edit-section"
                >
                  <option value="">Entire article</option>
                  {sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {`${"#".repeat(section.level)} ${section.title}`}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="mt-3 block text-xs font-semibold text-[#898997]">
              What’s wrong or missing?
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={8000}
                required
                rows={5}
                placeholder="Describe the mistake, missing rule, or proposed correction."
                className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-[#12131a] px-3 py-2.5 text-sm leading-6 text-[#f7f0e4] outline-none placeholder:text-[#777984] focus:border-[#42d1b1]/50"
                data-testid="input-suggest-edit-body"
              />
            </label>
            <p className="mt-3 text-xs text-[#777984]">
              Admins are notified when you send a suggestion.
            </p>
            {error ? (
              <p className="mt-3 text-sm text-[#ff9b90]" role="alert">
                {error}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-[#c2c0c0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#42d1b1] px-4 py-2.5 text-sm font-bold text-[#101918] disabled:opacity-50"
                data-testid="button-submit-suggest-edit"
              >
                {busy ? "Sending…" : "Send suggestion"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}

