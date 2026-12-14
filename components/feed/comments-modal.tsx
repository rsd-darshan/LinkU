"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { TranslatableText } from "@/components/ui/translatable-text";

export type CommentModalAuthor = {
  id: string;
  role: "STUDENT" | "MENTOR" | "ADMIN";
  studentProfile: { fullName: string } | null;
  mentorProfile: { fullName: string } | null;
  imageUrl?: string | null;
  profileSlug?: string | null;
};

export type CommentModalEntry = {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: string;
  author: CommentModalAuthor;
};

function roleTag(role: "STUDENT" | "MENTOR" | "ADMIN") {
  if (role === "MENTOR") return "Mentor";
  if (role === "ADMIN") return "Admin";
  return "Student";
}

function displayName(author: CommentModalAuthor) {
  return author.studentProfile?.fullName || author.mentorProfile?.fullName || "User";
}

function AuthorAvatar({
  author,
  size = "md"
}: {
  author: CommentModalAuthor;
  size?: "sm" | "md";
}) {
  const name = displayName(author);
  const dim = size === "md" ? "h-10 w-10 text-body-sm" : "h-8 w-8 text-caption";

  return (
    <Link href={`/profile/${author.profileSlug ?? author.id}`} className="focus-ring shrink-0 rounded-full" title={name}>
      <Avatar imageUrl={author.imageUrl} name={name} className={dim} />
    </Link>
  );
}

/** Groups a flat comment list by parentId (null = top-level) so a thread of arbitrary depth
 * can be rendered recursively — the API already accepts any existing comment as a parent, so
 * the only thing that was capping replies at one level was this component never looking past
 * direct children. */
function groupByParent(comments: CommentModalEntry[]): Map<string | null, CommentModalEntry[]> {
  const map = new Map<string | null, CommentModalEntry[]>();
  for (const comment of comments) {
    const key = comment.parentId;
    const bucket = map.get(key);
    if (bucket) bucket.push(comment);
    else map.set(key, [comment]);
  }
  return map;
}

/** Indentation stops growing past this depth (Reddit-style) so a long reply chain doesn't
 * squeeze the thread into a sliver on narrower screens — replies keep nesting, just without
 * further visual indent beyond this point. */
const MAX_INDENT_DEPTH = 4;

type ThreadProps = {
  comment: CommentModalEntry;
  childrenByParent: Map<string | null, CommentModalEntry[]>;
  depth: number;
  meAvatar: ReactNode;
  replyDrafts: Record<string, string>;
  replyOpenByComment: Record<string, boolean>;
  onToggleReply?: (commentId: string) => void;
  onReplyDraftChange?: (commentId: string, value: string) => void;
  onSubmitReply?: (parentId: string) => void;
};

function CommentThread({
  comment,
  childrenByParent,
  depth,
  meAvatar,
  replyDrafts,
  replyOpenByComment,
  onToggleReply,
  onReplyDraftChange,
  onSubmitReply
}: ThreadProps) {
  const replies = childrenByParent.get(comment.id) ?? [];
  const nextDepth = Math.min(depth + 1, MAX_INDENT_DEPTH);

  return (
    <div className={depth > 0 ? "border-l-2 border-line pl-3" : ""}>
      <div className="flex gap-2.5">
        <AuthorAvatar author={comment.author} size={depth > 0 ? "sm" : "md"} />
        <div className="min-w-0 flex-1">
          <p className="text-meta text-ink-secondary">
            <span className="font-bold text-ink">{displayName(comment.author)}</span>
            <span className="text-ink-secondary"> · {roleTag(comment.author.role)}</span>
          </p>
          <TranslatableText text={comment.body} className="mt-0.5 whitespace-pre-wrap text-body-sm leading-relaxed text-ink" />

          {onToggleReply ? (
            <button
              type="button"
              className="focus-ring mt-1.5 text-meta font-bold text-brand-600 hover:text-brand-700 hover:underline"
              onClick={() => onToggleReply(comment.id)}
            >
              Reply
            </button>
          ) : null}

          {replyOpenByComment[comment.id] && onReplyDraftChange && onSubmitReply ? (
            <div className="mt-2 flex items-center gap-2">
              <div className="hidden shrink-0 sm:block">{meAvatar}</div>
              <input
                className="input-app min-h-0 flex-1"
                placeholder="Write a reply..."
                value={replyDrafts[comment.id] || ""}
                onChange={(e) => onReplyDraftChange(comment.id, e.target.value)}
                aria-label="Write a reply"
              />
              <Button type="button" variant="secondary" onClick={() => onSubmitReply(comment.id)}>
                Reply
              </Button>
            </div>
          ) : null}

          {replies.length > 0 ? (
            <div className="mt-3 space-y-3">
              {replies.map((reply) => (
                <CommentThread
                  key={reply.id}
                  comment={reply}
                  childrenByParent={childrenByParent}
                  depth={nextDepth}
                  meAvatar={meAvatar}
                  replyDrafts={replyDrafts}
                  replyOpenByComment={replyOpenByComment}
                  onToggleReply={onToggleReply}
                  onReplyDraftChange={onReplyDraftChange}
                  onSubmitReply={onSubmitReply}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type CommentsModalProps = {
  open: boolean;
  onClose: () => void;
  postId: string;
  postTitle: string;
  comments: CommentModalEntry[];
  variant: "threaded" | "flat";
  commentDraft: string;
  onCommentDraftChange: (value: string) => void;
  onSubmitComment: () => void;
  currentUserImageUrl?: string | null;
  currentUserDisplayName?: string;
  replyDrafts?: Record<string, string>;
  replyOpenByComment?: Record<string, boolean>;
  onToggleReply?: (commentId: string) => void;
  onReplyDraftChange?: (commentId: string, value: string) => void;
  onSubmitReply?: (parentId: string) => void;
};

export function CommentsModal({
  open,
  onClose,
  postId,
  postTitle,
  comments,
  variant,
  commentDraft,
  onCommentDraftChange,
  onSubmitComment,
  currentUserImageUrl,
  currentUserDisplayName = "",
  replyDrafts = {},
  replyOpenByComment = {},
  onToggleReply,
  onReplyDraftChange,
  onSubmitReply
}: CommentsModalProps) {
  const titleId = "comments-modal-title";
  const composerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => composerRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [open, postId]);

  if (!open) return null;

  const meAvatar = <Avatar imageUrl={currentUserImageUrl} name={currentUserDisplayName || "You"} className="h-9 w-9 text-caption" />;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
      <button
        type="button"
        aria-label="Close comments"
        className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="animate-fade-in relative z-10 flex max-h-[min(86dvh,calc(100dvh-1.5rem))] w-full max-w-2xl flex-col rounded-2xl border border-line bg-page shadow-2xl"
        style={{ paddingTop: "max(0rem, env(safe-area-inset-top, 0px))" }}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 pb-3 pt-1">
          <div className="min-w-0">
            <h2 id={titleId} className="text-title-sm font-bold tracking-tight text-ink">
              Comments
            </h2>
            <p className="mt-0.5 line-clamp-2 text-meta text-ink-secondary">{postTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary transition hover:bg-line hover:text-ink"
            aria-label="Close"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-3">
          {variant === "flat" ? (
            <ul className="space-y-4">
              {comments.map((comment) => (
                <li key={comment.id} className="flex gap-3">
                  <AuthorAvatar author={comment.author} />
                  <div className="min-w-0 flex-1">
                    <p className="text-meta text-ink-secondary">
                      <span className="font-bold text-ink">{displayName(comment.author)}</span>
                      <span className="text-ink-secondary"> · {roleTag(comment.author.role)}</span>
                    </p>
                    <TranslatableText text={comment.body} className="mt-1 whitespace-pre-wrap text-body-sm leading-relaxed text-ink" />
                  </div>
                </li>
              ))}
              {comments.length === 0 ? (
                <p className="py-6 text-center text-meta text-ink-secondary">No comments yet. Start the thread.</p>
              ) : null}
            </ul>
          ) : (
            <div className="space-y-4">
              {(() => {
                const childrenByParent = groupByParent(comments);
                const topLevel = childrenByParent.get(null) ?? [];
                if (topLevel.length === 0) {
                  return <p className="py-6 text-center text-meta text-ink-secondary">No comments yet. Start the conversation.</p>;
                }
                return topLevel.map((comment) => (
                  <div key={comment.id} className="border-b border-line pb-4 last:border-0">
                    <CommentThread
                      comment={comment}
                      childrenByParent={childrenByParent}
                      depth={0}
                      meAvatar={meAvatar}
                      replyDrafts={replyDrafts}
                      replyOpenByComment={replyOpenByComment}
                      onToggleReply={onToggleReply}
                      onReplyDraftChange={onReplyDraftChange}
                      onSubmitReply={onSubmitReply}
                    />
                  </div>
                ));
              })()}
            </div>
          )}
        </div>

        <footer
          className="shrink-0 border-t border-line bg-page px-4 py-3"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="flex items-center gap-2">
            {meAvatar}
            <input
              ref={composerRef}
              className="input-app min-h-0 flex-1"
              placeholder={variant === "threaded" ? "Write your comment..." : "Write a comment..."}
              value={commentDraft}
              onChange={(e) => onCommentDraftChange(e.target.value)}
              aria-label="Write a comment"
            />
            <Button type="button" variant="secondary" onClick={onSubmitComment}>
              Post
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
