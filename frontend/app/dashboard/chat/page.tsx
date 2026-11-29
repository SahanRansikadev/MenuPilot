"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  LogOut,
  MessageCircle,
  Menu,
  Send,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../../../lib/api";

type UserRole = "admin" | "kitchenTeam";
type ChatUser = { id: string; name: string; email: string; role: UserRole };
type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "MP";
}

function roleLabel(role: UserRole) {
  return role === "admin" ? "Admin" : "Kitchen team";
}

function formatMessageTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default function TeamChatPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [pageError, setPageError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let interval: ReturnType<typeof setInterval> | undefined;

    async function refreshMessages() {
      try {
        const result = await request<{ messages: ChatMessage[] }>("/chat/messages");
        if (active) {
          setMessages(result.messages);
          setPageError("");
        }
      } catch (error) {
        if (active) setPageError(error instanceof Error ? error.message : "Unable to load team messages.");
      }
    }

    async function initializeChat() {
      try {
        const [account, result] = await Promise.all([
          request<{ user: ChatUser }>("/auth/me"),
          request<{ messages: ChatMessage[] }>("/chat/messages"),
        ]);
        if (!active) return;
        setUser(account.user);
        setMessages(result.messages);
        interval = setInterval(() => void refreshMessages(), 5000);
      } catch (error) {
        if (active) setPageError(error instanceof Error ? error.message : "Unable to open team chat.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void initializeChat();
    return () => {
      active = false;
      if (interval) clearInterval(interval);
    };
  }, []);

  const lastMessageId = messages.length ? messages[messages.length - 1].id : "";
  useEffect(() => {
    if (!loading && lastMessageId) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [lastMessageId, loading]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setPageError("");
    try {
      const result = await request<{ message: ChatMessage }>("/chat/messages", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setMessages((current) => (
        current.some((message) => message.id === result.message.id)
          ? current
          : [...current, result.message].slice(-100)
      ));
      setDraft("");
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to send your message.");
    } finally {
      setSending(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    setPageError("");
    try {
      await request("/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to sign out.");
      setSigningOut(false);
    }
  }

  const isAdmin = user?.role === "admin";
  const dashboardHref = isAdmin ? "/dashboard/admin" : "/dashboard/kitchen";
  const displayName = user?.name || (isAdmin ? "Administrator" : "Kitchen team");
  const initials = getInitials(displayName);

  return (
    <main className="guest-dashboard team-chat-dashboard">
      {sidebarOpen && <button className="dashboard-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}
      <aside className={`guest-sidebar${sidebarOpen ? " is-open" : ""}`}>
        <Link className="dashboard-brand" href={dashboardHref}>
          <span className="dashboard-brand-icon" aria-hidden="true" />
          <span>Menu<span>Pilot</span><small>{isAdmin ? "ADMIN CONSOLE" : "KITCHEN TEAM"}</small></span>
        </Link>
        <button className="dashboard-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={19} /></button>
        <div className="guest-profile">
          <span className="guest-avatar">{initials}</span>
          <span><b>{displayName}</b><small>{user?.email || roleLabel(user?.role || "kitchenTeam")}</small></span>
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="dashboard-nav" aria-label="Team chat navigation">
          <Link className="active" aria-current="page" href="/dashboard/chat"><MessageCircle size={18} /><span>Team chat</span></Link>
          <Link href={dashboardHref} onClick={() => setSidebarOpen(false)}><ClipboardList size={18} /><span>{isAdmin ? "Admin dashboard" : "Assigned tasks"}</span></Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="help-icon"><CircleHelp size={17} /></span>
            <div><b>Team coordination</b><small>Admin and kitchen team.</small></div>
            <a href={dashboardHref} aria-label="Open dashboard"><ArrowUpRight size={16} /></a>
          </div>
          <button className="sidebar-logout" onClick={signOut} disabled={signingOut}>
            <LogOut size={17} /> {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <section className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumb">
            <button className="dashboard-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <span>Workspace</span><ChevronRight size={15} /><b>Team chat</b>
          </div>
          <div className="dashboard-top-actions">
            <span className="dashboard-date">Admin and kitchen team</span>
            <div className="dashboard-account">
              <span className="top-avatar">{initials}</span>
              <span className="dashboard-account-info"><b>{displayName}</b><small>{roleLabel(user?.role || "kitchenTeam")}</small></span>
            </div>
            <button className="dashboard-logout" onClick={signOut} disabled={signingOut} aria-label={signingOut ? "Signing out..." : "Sign out"} title={signingOut ? "Signing out..." : "Sign out"}>
              <LogOut size={15} /><span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </header>

        <div className="dashboard-content dashboard-section-content admin-content team-chat-content">
          <section className="dashboard-welcome">
            <div>
              <div className="dashboard-eyebrow"><i /> OPERATIONS CHAT</div>
              <h1>Team chat</h1>
              <p>Coordinate bookings, recipes and kitchen preparation.</p>
            </div>
            <span className="booking-total">Admin + Kitchen team</span>
          </section>
          {pageError && <p className="dashboard-auth-error" role="alert">{pageError}</p>}

          <section className="team-chat-card" aria-label="Admin and kitchen team chat">
            <header className="team-chat-card-heading">
              <div><h2>Admin and kitchen</h2><p>Messages refresh automatically.</p></div>
              <span className="team-chat-channel"><i /> Shared channel</span>
            </header>
            <div className="team-chat-messages" aria-live="polite" aria-label="Chat messages">
              {loading ? (
                <div className="admin-empty-state">Loading team messages...</div>
              ) : messages.length ? (
                messages.map((message) => {
                  const ownMessage = message.senderId === user?.id;
                  return (
                    <article className={`team-chat-message${ownMessage ? " own" : ""}`} key={message.id}>
                      <div className="team-chat-message-meta">
                        <b>{ownMessage ? "You" : message.senderName}</b>
                        <span>{roleLabel(message.senderRole)}</span>
                        <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                      </div>
                      <p>{message.text}</p>
                    </article>
                  );
                })
              ) : (
                <div className="admin-empty-state"><MessageCircle size={23} /><b>No messages yet</b><span>Start the conversation with your team.</span></div>
              )}
              <div ref={messagesEndRef} />
            </div>
            <form className="team-chat-form" onSubmit={(event) => void sendMessage(event)}>
              <label className="visually-hidden" htmlFor="team-chat-draft">Write a message</label>
              <textarea
                id="team-chat-draft"
                maxLength={2000}
                rows={2}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a message to the admin and kitchen team..."
                disabled={sending}
              />
              <button className="admin-primary-button" type="submit" disabled={sending || !draft.trim()}>
                <Send size={15} />{sending ? "Sending..." : "Send"}
              </button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}
