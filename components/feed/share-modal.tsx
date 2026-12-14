"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";

type ShareModalProps = {
  postId: string;
  postTitle: string;
  isOpen: boolean;
  onClose: () => void;
  onShare: () => void;
};

type ConnectionUser = {
  id: string;
  imageUrl?: string | null;
  studentProfile: { fullName: string } | null;
  mentorProfile: { fullName: string } | null;
};

type Connection = {
  id: string;
  requesterId: string;
  receiverId: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  requester: ConnectionUser;
  receiver: ConnectionUser;
};

function TwitterIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}

function ShareOutIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 4h5v5" />
      <path d="M17 4l-7 7" />
      <path d="M15 11v4.5H4.5V5H9" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M8 3H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3M8 3a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M8 3a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m0 0h2a2 2 0 0 1 2 2v2m-6 0h6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M16.707 5.293a1 1 0 0 1 0 1.414l-8 8a1 1 0 0 1-1.414 0l-4-4a1 1 0 0 1 1.414-1.414L8 12.586l7.293-7.293a1 1 0 0 1 1.414 0z" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
    </svg>
  );
}

function shareActionClass() {
  return "focus-ring flex items-center justify-center gap-2 rounded-xl border border-line bg-page-subtle px-4 py-3 text-body-sm font-semibold text-ink transition duration-fast hover:border-brand-300 hover:bg-page";
}

function connectionName(user: ConnectionUser) {
  return user.studentProfile?.fullName || user.mentorProfile?.fullName || "User";
}

export function ShareModal({ postId, postTitle, isOpen, onClose, onShare }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedConnections, setSelectedConnections] = useState<Set<string>>(new Set());
  const [sharingToConnections, setSharingToConnections] = useState(false);
  const [showConnections, setShowConnections] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/post/${postId}` : "";

  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [copied]);

  useEffect(() => {
    if (isOpen) {
      fetch("/api/profile")
        .then((res) => res.json())
        .then((data: { user?: { id: string } }) => setCurrentUserId(data.user?.id || ""))
        .catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && showConnections && currentUserId) {
      fetch("/api/connections")
        .then((res) => res.json())
        .then((data: { connections: Connection[] }) => {
          setConnections((data.connections || []).filter((c) => c.status === "ACCEPTED"));
        })
        .catch(() => {});
    }
  }, [isOpen, showConnections, currentUserId]);

  useEffect(() => {
    if (!isOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onShare();
    } catch {
      const textArea = document.createElement("textarea");
      textArea.value = shareUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setCopied(true);
      onShare();
    }
  };

  const handleNativeShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: postTitle || "Conitibi Post",
          text: postTitle || "Check out this post on Conitibi",
          url: shareUrl
        });
        onShare();
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        console.error("Share failed:", err);
      }
    }
  };

  const handleTwitterShare = () => {
    const text = encodeURIComponent(postTitle || "Check out this post on Conitibi");
    const url = encodeURIComponent(shareUrl);
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, "_blank", "noopener,noreferrer");
    onShare();
  };

  const handleFacebookShare = () => {
    const url = encodeURIComponent(shareUrl);
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, "_blank", "noopener,noreferrer");
    onShare();
  };

  const handleShareToConnections = async () => {
    if (selectedConnections.size === 0) return;
    setSharingToConnections(true);
    try {
      const response = await fetch(`/api/feed/${postId}/share-to-connections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionIds: Array.from(selectedConnections) })
      });
      const data = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "Failed to share");
      onShare();
      setSelectedConnections(new Set());
      setShowConnections(false);
    } catch (err) {
      console.error("Failed to share to connections:", err);
    } finally {
      setSharingToConnections(false);
    }
  };

  const toggleConnection = (connectionId: string) => {
    setSelectedConnections((prev) => {
      const next = new Set(prev);
      if (next.has(connectionId)) next.delete(connectionId);
      else next.add(connectionId);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
      <button type="button" aria-label="Close share dialog" className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="animate-fade-in relative z-10 w-full max-w-md rounded-2xl border border-line bg-page shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 pb-3 pt-4">
          <div className="min-w-0">
            <h2 id="share-modal-title" className="text-title-sm font-bold tracking-tight text-ink">
              Share post
            </h2>
            <p className="mt-0.5 text-meta text-ink-secondary">Send to your connections or copy the link.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-secondary transition hover:bg-line hover:text-ink"
            aria-label="Close"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="space-y-4 px-4 py-4">
          <div className="flex items-center gap-2 rounded-xl border border-line bg-page-subtle px-3 py-2.5">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="w-full min-w-0 flex-1 bg-transparent text-body-sm text-ink-secondary outline-none"
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="focus-ring shrink-0 rounded-full border border-line bg-page px-3 py-1.5 text-caption font-bold text-ink transition hover:bg-page-subtle"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowConnections((v) => !v)}
            className="focus-ring flex w-full items-center justify-between rounded-xl border border-line bg-page-subtle px-4 py-3 text-body-sm font-semibold text-ink transition duration-fast hover:border-brand-300"
            aria-expanded={showConnections}
          >
            <span className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <UsersIcon />
              </span>
              Share to connections
            </span>
            <span className="text-caption font-bold text-brand-600">
              {selectedConnections.size > 0 ? `${selectedConnections.size} selected` : ""}
            </span>
          </button>

          {showConnections ? (
            <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-page-subtle p-2">
              {connections.length === 0 ? (
                <p className="px-2 py-4 text-center text-body-sm text-ink-secondary">
                  No connections yet.{" "}
                  <Link href="/networking" className="font-semibold text-brand-600 hover:underline">
                    Find people to connect with
                  </Link>
                </p>
              ) : (
                connections.map((connection) => {
                  const other = connection.requesterId === currentUserId ? connection.receiver : connection.requester;
                  const name = connectionName(other);
                  const isSelected = selectedConnections.has(connection.id);
                  return (
                    <label
                      key={connection.id}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg p-2 transition duration-fast ${
                        isSelected ? "bg-brand-50" : "hover:bg-page"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleConnection(connection.id)}
                        className="h-4 w-4 rounded border-line text-brand-600 focus:ring-brand-500"
                      />
                      <Avatar imageUrl={other.imageUrl} name={name} className="h-8 w-8 text-caption" />
                      <span className="flex-1 truncate text-body-sm font-medium text-ink">{name}</span>
                    </label>
                  );
                })
              )}
              {connections.length > 0 && selectedConnections.size > 0 && (
                <Button type="button" onClick={() => void handleShareToConnections()} disabled={sharingToConnections} className="mt-1 w-full">
                  {sharingToConnections
                    ? "Sharing..."
                    : `Share to ${selectedConnections.size} connection${selectedConnections.size > 1 ? "s" : ""}`}
                </Button>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => void handleCopyLink()} className={shareActionClass()}>
              {copied ? (
                <>
                  <CheckIcon />
                  Copied!
                </>
              ) : (
                <>
                  <CopyIcon />
                  Copy link
                </>
              )}
            </button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <button type="button" onClick={() => void handleNativeShare()} className={shareActionClass()}>
                <ShareOutIcon />
                Share...
              </button>
            )}
            <button type="button" onClick={handleTwitterShare} className={shareActionClass()}>
              <TwitterIcon />
              Twitter
            </button>
            <button type="button" onClick={handleFacebookShare} className={shareActionClass()}>
              <FacebookIcon />
              Facebook
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
