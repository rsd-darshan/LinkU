"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CommentsModal } from "./comments-modal";
import { PostActionBar } from "./post-action-bar";
import { ShareModal } from "./share-modal";
import { StateMessage } from "@/components/ui/state-message";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/ui/avatar";
import { TranslateToggleLink, useTranslation } from "@/components/ui/translatable-text";

type Channel = {
  id: string;
  name: string;
  slug: string;
  universityName: string | null;
  description: string | null;
  _count?: {
    posts: number;
    members: number;
  };
};

type FeedPost = {
  id: string;
  title: string;
  body: string;
  mediaUrls: string[];
  createdAt: string;
  upvotes: number;
  hasUpvoted?: boolean;
  shareCount: number;
  commentCount: number;
  channel: {
    id: string;
    slug: string;
    name: string;
    universityName: string | null;
  } | null;
  author: {
    id: string;
    role: "STUDENT" | "MENTOR" | "ADMIN";
    studentProfile: { fullName: string } | null;
    mentorProfile: { fullName: string } | null;
    imageUrl?: string | null;
    profileSlug?: string | null;
  };
};

type FeedComment = {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: string;
  author: {
    id: string;
    role: "STUDENT" | "MENTOR" | "ADMIN";
    studentProfile: { fullName: string } | null;
    mentorProfile: { fullName: string } | null;
    imageUrl?: string | null;
    profileSlug?: string | null;
  };
};

function roleTag(role: "STUDENT" | "MENTOR" | "ADMIN") {
  if (role === "MENTOR") return "Mentor";
  if (role === "ADMIN") return "Admin";
  return "Student";
}

function authorDisplayName(author: FeedPost["author"]) {
  return author.studentProfile?.fullName || author.mentorProfile?.fullName || "User";
}

type FeedClientProps = {
  initialPostId?: string;
};

type ApiFeedPost = Omit<FeedPost, "createdAt"> & { createdAt: string | Date };

function mapApiPostToFeedPost(p: ApiFeedPost): FeedPost {
  return {
    ...p,
    createdAt: typeof p.createdAt === "string" ? p.createdAt : new Date(p.createdAt).toISOString(),
    mediaUrls: Array.isArray(p.mediaUrls) ? p.mediaUrls : [],
    upvotes: typeof p.upvotes === "number" ? p.upvotes : 0,
    shareCount: typeof p.shareCount === "number" ? p.shareCount : 0,
    commentCount: typeof p.commentCount === "number" ? p.commentCount : 0,
    hasUpvoted: Boolean(p.hasUpvoted),
    channel: p.channel ?? null,
    author: p.author
  };
}

type PostCardProps = {
  post: FeedPost;
  postIndex: number;
  initialPostId?: string;
  commentModalPostId: string | null;
  onUpvote: () => void;
  onToggleComments: () => void;
  onShare: () => void;
};

function PostCard({ post, postIndex, initialPostId, commentModalPostId, onUpvote, onToggleComments, onShare }: PostCardProps) {
  const displayName = authorDisplayName(post.author);
  const { offer, state, translated, showTranslated, toggle } = useTranslation(`${post.title}\n\n${post.body}`);

  return (
    <article
      id={`post-${post.id}`}
      className={`animate-fade-in-up rounded-2xl border border-line bg-page p-4 shadow-sm transition-shadow duration-fast ease-smooth sm:p-5 ${
        initialPostId === post.id ? "ring-2 ring-brand-200 ring-offset-2 ring-offset-page" : "hover:shadow-md"
      }`}
      style={{ animationDelay: `${Math.min(postIndex, 8) * 40}ms`, animationFillMode: "backwards" }}
    >
      <div className="flex gap-3 sm:gap-4">
        <Link href={`/profile/${post.author.profileSlug ?? post.author.id}`} className="focus-ring h-fit shrink-0 rounded-full">
          <Avatar imageUrl={post.author.imageUrl} name={displayName} className="h-11 w-11 text-body-sm" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/profile/${post.author.profileSlug ?? post.author.id}`} className="truncate text-tweet font-bold text-ink hover:underline">
              {displayName}
            </Link>
            <span className="text-meta font-normal text-ink-secondary">· {roleTag(post.author.role)} · </span>
            <time className="text-meta text-ink-secondary" dateTime={post.createdAt}>
              {new Date(post.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </time>
            {post.channel ? (
              <Link
                href={`/channels?slug=${post.channel.slug}`}
                className="text-meta font-semibold text-brand-600 hover:text-brand-700 hover:underline"
              >
                /{post.channel.slug}
              </Link>
            ) : null}
            {initialPostId === post.id ? (
              <span className="rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Shared
              </span>
            ) : null}
          </div>
          {showTranslated && translated ? (
            <p className="mt-2.5 whitespace-pre-wrap text-tweet font-normal leading-relaxed text-ink">{translated}</p>
          ) : (
            <>
              <h2 className="mt-1.5 border-b border-line/70 pb-2 text-title-sm font-bold tracking-tight text-ink">{post.title}</h2>
              <p className="mt-2.5 whitespace-pre-wrap text-tweet font-normal leading-relaxed text-ink">{post.body}</p>
            </>
          )}
          {offer ? <TranslateToggleLink state={state} showTranslated={showTranslated} onToggle={() => void toggle()} /> : null}
          {(post.mediaUrls ?? []).length > 0 ? (
            <div className="mt-3 grid grid-cols-1 gap-2 overflow-hidden rounded-xl border border-line/80 sm:grid-cols-2">
              {(post.mediaUrls ?? []).map((url) =>
                /\.(mp4|webm|mov)$/i.test(url) ? (
                  <video key={url} src={url} controls className="max-h-80 w-full bg-black object-contain" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={url} src={url} alt="" className="max-h-80 w-full object-cover" />
                )
              )}
            </div>
          ) : null}
          <div className="mt-4 w-full max-w-xl border-t border-line/60 pt-3">
            <PostActionBar
              upvotes={post.upvotes}
              commentCount={post.commentCount}
              shareCount={post.shareCount}
              hasUpvoted={Boolean(post.hasUpvoted)}
              commentsPanelOpen={commentModalPostId === post.id}
              onUpvote={onUpvote}
              onToggleComments={onToggleComments}
              onShare={onShare}
            />
          </div>
        </div>
      </div>
    </article>
  );
}

export function FeedClient({ initialPostId }: FeedClientProps = {}) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [selectedChannelSlug, setSelectedChannelSlug] = useState("all");
  const [currentUserImageUrl, setCurrentUserImageUrl] = useState<string | null>(null);
  const [currentUserDisplayName, setCurrentUserDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharePostId, setSharePostId] = useState<string | null>(null);

  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostBody, setNewPostBody] = useState("");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpenByComment, setReplyOpenByComment] = useState<Record<string, boolean>>({});
  const [commentModalPostId, setCommentModalPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, FeedComment[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const upvoteInFlight = useRef<Set<string>>(new Set());

  async function loadChannels() {
    const response = await fetch("/api/channels");
    const data = (await response.json()) as { channels: Channel[]; error?: string };
    if (!response.ok) throw new Error(data.error || "Failed to load channels");
    setChannels(data.channels || []);
  }

  const feedQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedChannelSlug && selectedChannelSlug !== "all") params.set("channel", selectedChannelSlug);
    return params.toString();
  }, [selectedChannelSlug]);

  const commentModalPost = useMemo(
    () => (commentModalPostId ? posts.find((p) => p.id === commentModalPostId) ?? null : null),
    [commentModalPostId, posts]
  );

  async function loadPosts() {
    const response = await fetch(`/api/feed${feedQuery ? `?${feedQuery}` : ""}`, { cache: "no-store" });
    const data = (await response.json()) as { posts: FeedPost[]; error?: string };
    if (!response.ok) throw new Error(data.error || "Failed to load posts");
    setPosts(
      (data.posts || []).map((post) => ({
        ...post,
        mediaUrls: Array.isArray(post.mediaUrls) ? post.mediaUrls : [],
        hasUpvoted: Boolean(post.hasUpvoted),
        shareCount: typeof post.shareCount === "number" ? post.shareCount : 0,
        commentCount: typeof post.commentCount === "number" ? post.commentCount : 0
      }))
    );
  }

  async function loadCurrentUser() {
    const profileRes = await fetch("/api/profile");
    if (profileRes.status === 401) return;
    const profile = (await profileRes.json()) as {
      studentProfile?: { fullName: string } | null;
      mentorProfile?: { fullName: string } | null;
      imageUrl?: string | null;
      error?: string;
    };
    if (!profileRes.ok) throw new Error(profile.error || "Failed to load current user");

    setCurrentUserImageUrl(profile.imageUrl ?? null);
    setCurrentUserDisplayName(
      profile.studentProfile?.fullName || profile.mentorProfile?.fullName || ""
    );
  }

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        await loadChannels();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load channels");
      }
      try {
        await loadCurrentUser();
      } catch {
        // Non-blocking: side panel stays empty, feed still loads
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, []);

  useEffect(() => {
    const run = async () => {
      setError(null);
      try {
        await loadPosts();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load posts");
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedQuery, channels.length]);

  useEffect(() => {
    if (initialPostId && posts.length > 0) {
      const timer = setTimeout(() => {
        const element = document.getElementById(`post-${initialPostId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [initialPostId, posts.length]);

  useEffect(() => {
    if (!initialPostId || posts.length === 0) return;
    const postExists = posts.some((p) => p.id === initialPostId);
    if (postExists) return;
    fetch(`/api/feed/${initialPostId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.post) {
          const p = data.post;
          setPosts((prev) => [
            {
              id: p.id,
              title: p.title,
              body: p.body,
              mediaUrls: Array.isArray(p.mediaUrls) ? p.mediaUrls : [],
              createdAt: p.createdAt,
              upvotes: p.upvotes ?? 0,
              hasUpvoted: Boolean(p.hasUpvoted),
              shareCount: p.shareCount ?? 0,
              commentCount: p.commentCount ?? 0,
              channel: p.channel,
              author: p.author
            },
            ...prev
          ]);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- use posts.length (not posts) to avoid refetch loops when other posts change
  }, [initialPostId, posts.length]);

  async function createPost() {
    if (!newPostTitle.trim() || !newPostBody.trim()) {
      setError("Title and body are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newPostTitle,
          body: newPostBody
        })
      });
      const data = (await response.json()) as { post?: ApiFeedPost; error?: string };
      if (!response.ok || !data.post) throw new Error(data.error || "Failed to create post");
      const mapped = mapApiPostToFeedPost(data.post);
      setNewPostTitle("");
      setNewPostBody("");
      setPosts((prev) => {
        const without = prev.filter((post) => post.id !== mapped.id);
        return [mapped, ...without];
      });
      void loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish post");
    } finally {
      setSubmitting(false);
    }
  }

  async function upvotePost(postId: string) {
    if (upvoteInFlight.current.has(postId)) return;
    upvoteInFlight.current.add(postId);

    // Optimistic: flip the button instantly instead of waiting on the round-trip, then
    // reconcile with the server response (or roll back on failure).
    const previous = posts.find((p) => p.id === postId);
    if (!previous) {
      upvoteInFlight.current.delete(postId);
      return;
    }
    const optimisticUpvoted = !previous.hasUpvoted;
    const optimisticCount = previous.upvotes + (optimisticUpvoted ? 1 : -1);
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, upvotes: optimisticCount, hasUpvoted: optimisticUpvoted } : p))
    );

    try {
      const response = await fetch(`/api/feed/${postId}/upvote`, { method: "POST" });
      const data = (await response.json()) as { post?: { id: string; upvotes: number; hasUpvoted?: boolean }; error?: string };
      if (!response.ok || !data.post) throw new Error(data.error || "Failed to upvote");
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, upvotes: data.post!.upvotes, hasUpvoted: Boolean(data.post?.hasUpvoted) } : p
        )
      );
    } catch (err) {
      setPosts((prev) => (prev.some((p) => p.id === postId) ? prev.map((p) => (p.id === postId ? previous : p)) : prev));
      setError(err instanceof Error ? err.message : "Failed to upvote");
    } finally {
      upvoteInFlight.current.delete(postId);
    }
  }

  async function loadComments(postId: string) {
    const response = await fetch(`/api/feed/${postId}/comments`);
    const data = (await response.json()) as { comments?: FeedComment[]; error?: string };
    if (!response.ok) throw new Error(data.error || "Failed loading comments");
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]:
        data.comments?.map((comment) => ({
          ...comment,
          parentId: comment.parentId || null
        })) || []
    }));
  }

  function toggleComments(postId: string) {
    setCommentModalPostId((prev) => (prev === postId ? null : postId));
  }

  useEffect(() => {
    const id = commentModalPostId;
    if (!id) return;
    if (commentsByPost[id] !== undefined) return;
    void loadComments(id).catch((err) =>
      setError(err instanceof Error ? err.message : "Failed loading comments")
    );
    // Intentionally load when the sheet opens for a post id; avoid re-running on every comments map update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commentModalPostId]);

  async function submitComment(postId: string) {
    const draft = (commentDrafts[postId] || "").trim();
    if (!draft) return;
    try {
      const response = await fetch(`/api/feed/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft })
      });
      const data = (await response.json()) as { comment?: FeedComment; error?: string };
      if (!response.ok || !data.comment) throw new Error(data.error || "Failed to post comment");

      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), data.comment!]
      }));
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      setPosts((prev) => prev.map((post) => (post.id === postId ? { ...post, commentCount: post.commentCount + 1 } : post)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to post comment");
    }
  }

  async function submitReply(postId: string, parentId: string) {
    const draft = (replyDrafts[parentId] || "").trim();
    if (!draft) return;
    try {
      const response = await fetch(`/api/feed/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft, parentId })
      });
      const data = (await response.json()) as { comment?: FeedComment; error?: string };
      if (!response.ok || !data.comment) throw new Error(data.error || "Failed to post reply");

      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), data.comment!]
      }));
      setReplyDrafts((prev) => ({ ...prev, [parentId]: "" }));
      setReplyOpenByComment((prev) => ({ ...prev, [parentId]: false }));
      setPosts((prev) => prev.map((post) => (post.id === postId ? { ...post, commentCount: post.commentCount + 1 } : post)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to post reply");
    }
  }

  async function sharePost(postId: string) {
    setSharePostId(postId);
    setShareModalOpen(true);
  }

  async function handleShareConfirm() {
    if (!sharePostId) return;
    try {
      const response = await fetch(`/api/feed/${sharePostId}/share`, { method: "POST" });
      const data = (await response.json()) as { post?: { id: string; shareCount: number }; error?: string };
      if (!response.ok || !data.post) throw new Error(data.error || "Failed to share");
      setPosts((prev) =>
        prev.map((post) => (post.id === sharePostId ? { ...post, shareCount: data.post!.shareCount } : post))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to share post");
    }
  }

  return (
    <div className="min-h-0 space-y-4">
      {loading ? (
        <div className="space-y-4 py-6">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : null}
      {error && !loading ? (
        <div className="py-2">
          <StateMessage variant="error" title="Couldn't load feed" description={error} />
        </div>
      ) : null}
      {initialPostId ? (
        <div className="flex items-center gap-3 rounded-xl border border-brand-500/30 bg-brand-500/15 px-4 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-500 text-white">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 4h5v5" />
              <path d="M17 4l-7 7" />
              <path d="M15 11v4.5H4.5V5H9" />
            </svg>
          </span>
          <div>
            <p className="text-tweet font-bold text-ink">Shared post</p>
            <p className="text-meta text-ink-secondary">Scroll to the highlighted post below.</p>
          </div>
        </div>
      ) : null}
      <div className="min-h-0">
        <main className="mx-auto max-w-full space-y-3">
          {channels.length > 0 ? (
            <div className="scrollbar-hide -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
              <button
                type="button"
                className={`chip-app shrink-0 ${selectedChannelSlug === "all" ? "active" : ""}`}
                onClick={() => setSelectedChannelSlug("all")}
              >
                All
              </button>
              {channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  className={`chip-app shrink-0 ${selectedChannelSlug === channel.slug ? "active" : ""}`}
                  onClick={() => setSelectedChannelSlug(channel.slug)}
                >
                  {channel.name}
                </button>
              ))}
            </div>
          ) : null}

          <section className="card-app-section">
            <div className="flex items-start gap-3">
              <Avatar imageUrl={currentUserImageUrl} name={currentUserDisplayName || "You"} className="h-11 w-11 shrink-0 text-body-sm" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <input
                  id="feed-post-title"
                  className="w-full border-0 bg-transparent p-0 text-body font-bold text-ink placeholder:text-ink-tertiary outline-none focus:ring-0"
                  placeholder="Give your post a title..."
                  value={newPostTitle}
                  onChange={(e) => setNewPostTitle(e.target.value)}
                  suppressHydrationWarning
                />
                <textarea
                  id="feed-post-body"
                  className="min-h-[3.5rem] w-full resize-y border-0 bg-transparent p-0 text-tweet leading-relaxed text-ink placeholder:text-ink-secondary outline-none focus:ring-0"
                  placeholder="What's on your mind?"
                  rows={2}
                  value={newPostBody}
                  onChange={(e) => setNewPostBody(e.target.value)}
                  suppressHydrationWarning
                />
                <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
                  <Button type="button" onClick={() => void createPost()} disabled={submitting}>
                    {submitting ? "Posting..." : "Post"}
                  </Button>
                </div>
              </div>
            </div>
          </section>

          <div className="space-y-3">
          {posts.map((post, postIndex) => (
            <PostCard
              key={post.id}
              post={post}
              postIndex={postIndex}
              initialPostId={initialPostId}
              commentModalPostId={commentModalPostId}
              onUpvote={() => void upvotePost(post.id)}
              onToggleComments={() => void toggleComments(post.id)}
              onShare={() => void sharePost(post.id)}
            />
          ))}
          {!loading && !error && posts.length === 0 ? (
            <div className="p-6">
              <StateMessage
                variant="empty"
                title="Nothing posted yet"
                description="Be the first to post and start the conversation."
              />
            </div>
          ) : null}
          </div>
        </main>
      </div>
      {commentModalPost ? (
        <CommentsModal
          open
          onClose={() => setCommentModalPostId(null)}
          postId={commentModalPost.id}
          postTitle={commentModalPost.title}
          comments={commentsByPost[commentModalPost.id] || []}
          variant="threaded"
          commentDraft={commentDrafts[commentModalPost.id] || ""}
          onCommentDraftChange={(value) =>
            setCommentDrafts((prev) => ({ ...prev, [commentModalPost.id]: value }))
          }
          onSubmitComment={() => void submitComment(commentModalPost.id)}
          currentUserImageUrl={currentUserImageUrl}
          currentUserDisplayName={currentUserDisplayName}
          replyDrafts={replyDrafts}
          replyOpenByComment={replyOpenByComment}
          onToggleReply={(commentId) =>
            setReplyOpenByComment((prev) => ({ ...prev, [commentId]: !prev[commentId] }))
          }
          onReplyDraftChange={(commentId, value) =>
            setReplyDrafts((prev) => ({ ...prev, [commentId]: value }))
          }
          onSubmitReply={(parentId) => void submitReply(commentModalPost.id, parentId)}
        />
      ) : null}
      {sharePostId && (
        <ShareModal
          postId={sharePostId}
          postTitle={posts.find((p) => p.id === sharePostId)?.title || ""}
          isOpen={shareModalOpen}
          onClose={() => {
            setShareModalOpen(false);
            setSharePostId(null);
          }}
          onShare={handleShareConfirm}
        />
      )}
    </div>
  );
}
