import { useEffect, useState } from "react";

import { useNavigate } from "react-router-dom";

import {
  AudioLines,
  LogOut,
  Menu,
  X,
  MessageSquare,
  Volume2,
  VolumeX,
  Plus,
  Pencil,
  Trash2,
  LoaderCircle,
} from "lucide-react";

import ChatBox from "../components/ChatBox";
import MemoryPanel from "../components/MemoryPanel";
// =========================================
// API CONFIGURATION
// =========================================

const API_URL = import.meta.env.DEV
  ? "http://127.0.0.1:8000"
  : "https://robin-ai-assistant.onrender.com";

// =========================================
// AUTHENTICATED API REQUEST
// =========================================

async function request(path, method = "GET", body) {
  const token = localStorage.getItem("token");

  const headers = {
    Authorization: "Bearer " + token,
  };

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort();
  }, 90000);

  try {
    const res = await fetch(API_URL + path, {
      method,
      headers,
      signal: controller.signal,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    const data = await res.json().catch(() => null);

    if (localStorage.getItem("token") !== token) {
      throw new Error("Your account changed. Please log in again.");
    }

    if (res.status === 401) {
      signOut();

      throw new Error("Please sign in again.");
    }

    if (!res.ok || !data) {
      throw new Error(data?.error || "Robin is unavailable. Please try again.");
    }

    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out. Refresh to check your saved chats.");
    }

    if (err instanceof TypeError) {
      throw new Error("Couldn't reach Robin. Check your connection.");
    }

    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// =========================================
// CLEAR LOGIN SESSION
// =========================================

function signOut() {
  window.speechSynthesis?.cancel();

  localStorage.removeItem("token");
  localStorage.removeItem("username");

  window.location.replace("/");
}

// =========================================
// DASHBOARD COMPONENT
// =========================================

export default function Dashboard() {
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [voiceEnabled, setVoiceEnabled] = useState(true);

  const [profile, setProfile] = useState(null);

  const [chats, setChats] = useState([]);

  const [instance, setInstance] = useState(0);

  const [activeId, setActiveId] = useState(null);

  const [turns, setTurns] = useState(null);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  // =========================================
  // LOAD SAVED CONVERSATIONS
  // =========================================

  useEffect(() => {
    let current = true;

    function accountChanged(event) {
      if (event.key === "token" || event.key === null) {
        window.speechSynthesis?.cancel();

        navigate("/", { replace: true });
      }
    }

    async function load() {
      try {
        const data = await request("/chats");

        if (!current) return;

        setProfile(data.user);

        setChats(data.chats);

        const last = sessionStorage.getItem("robin-chat-" + data.user.id);

        const selected = data.chats.find((item) => String(item.id) === last);

        if (!selected) {
          setTurns([]);

          return;
        }

        const saved = await request("/chats/" + selected.id);

        if (current) {
          setActiveId(selected.id);

          setTurns(saved.turns);
        }
      } catch (err) {
        if (current) {
          setError(err.message);
        }
      }
    }

    window.addEventListener("storage", accountChanged);

    load();

    return () => {
      current = false;

      window.removeEventListener("storage", accountChanged);
    };
  }, [navigate]);

  // =========================================
  // SELECT CURRENT CONVERSATION
  // =========================================

  function select(id) {
    setActiveId(id);

    sessionStorage.setItem("robin-chat-" + profile.id, String(id));
  }

  // =========================================
  // NEW CHAT
  // =========================================

  function newChat() {
    window.speechSynthesis?.cancel();

    select(null);

    setInstance((value) => value + 1);

    setTurns([]);

    setError("");

    setSidebarOpen(false);
  }

  // =========================================
  // OPEN EXISTING CHAT
  // =========================================

  async function openChat(id) {
    setSidebarOpen(false);

    if (id === activeId && turns !== null && !error) {
      return;
    }

    window.speechSynthesis?.cancel();

    setBusy(true);

    setError("");

    setTurns(null);

    try {
      const saved = await request("/chats/" + id);

      select(id);

      setInstance((value) => value + 1);

      setTurns(saved.turns);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // =========================================
  // UPDATE SIDEBAR AFTER RESPONSE
  // =========================================

  function onReply(chat) {
    select(chat.id);

    setChats((list) => [chat, ...list.filter((item) => item.id !== chat.id)]);
  }

  // =========================================
  // RENAME OR DELETE CHAT
  // =========================================

  async function changeChat(item, remove) {
    let title;

    if (remove) {
      const confirmed = window.confirm(
        'Delete "' + item.title + '" and all its messages?',
      );

      if (!confirmed) return;
    } else {
      title = window.prompt("Rename conversation", item.title)?.trim();

      if (!title || title === item.title) {
        return;
      }

      if (Array.from(title).length > 100) {
        window.alert("Please use at most 100 characters.");

        return;
      }
    }

    setBusy(true);

    try {
      const path = "/chats/" + item.id;

      if (remove) {
        await request(path, "DELETE");

        setChats((list) => list.filter((chat) => chat.id !== item.id));

        if (item.id === activeId) {
          newChat();
        }
      } else {
        const updated = await request(path, "PATCH", { title });

        setChats((list) =>
          list.map((chat) => (chat.id === item.id ? updated : chat)),
        );
      }
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  // =========================================
  // LOGOUT
  // =========================================

  async function handleLogout() {
    window.speechSynthesis?.cancel();

    setBusy(true);

    try {
      await request("/logout", "POST");

      signOut();
    } catch (err) {
      window.alert(err.message);

      setBusy(false);
    }
  }

  const loading = turns === null && !error;

  const locked = busy || loading;

  const username = profile?.username || "";

  // =========================================
  // DASHBOARD UI
  // =========================================

  return (
    <div className="app-layout">
      {/* Mobile Overlay */}

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <AudioLines size={30} />
            Robin
          </div>

          <button
            className="mobile-menu"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={22} />
          </button>
        </div>

        {/* New Chat Button */}

        <button
          className="voice-toggle enabled"
          style={{
            marginTop: 25,
            borderRadius: 12,
          }}
          onClick={newChat}
          disabled={locked || !profile}
        >
          <Plus size={18} />
          New chat
        </button>

        {/* Chat History */}

        <div className="history-section" style={{ marginTop: 28 }}>
          <h4>Saved chats</h4>

          {profile && !chats.length && (
            <p className="empty-history">
              Your chats appear here after Robin replies.
            </p>
          )}

          {chats.map((item) => (
            <div
              key={item.id}
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 10,
                marginBottom: 4,

                background: activeId === item.id ? "#a394ff22" : "transparent",
              }}
            >
              {/* Open Chat */}

              <button
                className="history-item"
                title={item.title}
                style={{
                  flex: 1,
                  minWidth: 0,
                  margin: 0,
                  gap: 8,
                  paddingRight: 4,
                }}
                onClick={() => openChat(item.id)}
                disabled={locked}
                aria-current={activeId === item.id ? "true" : undefined}
              >
                <MessageSquare size={15} />

                <span>{item.title}</span>
              </button>

              {/* Rename Chat */}

              <button
                title="Rename"
                aria-label={"Rename " + item.title}
                disabled={locked}
                style={{
                  padding: "11px 7px",
                  color: "#bab6d8",
                }}
                onClick={() => changeChat(item, false)}
              >
                <Pencil size={15} />
              </button>

              {/* Delete Chat */}

              <button
                title="Delete"
                aria-label={"Delete " + item.title}
                disabled={locked}
                style={{
                  padding: "11px 8px",
                  color: "#dd9aaa",
                }}
                onClick={() => changeChat(item, true)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
        <MemoryPanel request={request} disabled={locked || !profile} />
        {/* User Profile */}

        <div className="sidebar-bottom">
          {profile && (
            <div className="user-profile">
              <div className="avatar">{username.charAt(0).toUpperCase()}</div>

              <div className="user-details">
                <h3>{username}</h3>

                <p>
                  <span className="status-dot"></span>
                  Signed in
                </p>
              </div>
            </div>
          )}

          {/* Logout Button */}

          <button className="logout-btn" onClick={handleLogout} disabled={busy}>
            <LogOut size={18} />
            Log out
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}

      <main className="main-area">
        <header className="dashboard-header">
          <div className="header-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu size={24} />
            </button>

            <h2>Robin Assistant</h2>
          </div>

          {/* Voice Toggle */}

          <button
            className={`voice-toggle ${voiceEnabled ? "enabled" : ""}`}
            onClick={() => {
              if (voiceEnabled) {
                window.speechSynthesis?.cancel();
              }

              setVoiceEnabled(!voiceEnabled);
            }}
            aria-pressed={voiceEnabled}
          >
            {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}

            {voiceEnabled ? "Voice on" : "Voice off"}
          </button>
        </header>

        {/* Loading and Error States */}

        {error ? (
          <div
            style={{
              margin: "auto",
              padding: 25,
            }}
          >
            <p className="mic-error" role="alert">
              {error}
            </p>

            <button
              className="voice-toggle enabled"
              style={{ margin: "auto" }}
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div
            role="status"
            style={{
              margin: "auto",
              display: "flex",
              gap: 10,
            }}
          >
            <LoaderCircle size={18} className="spinner" />
            Loading chats…
          </div>
        ) : (
          <ChatBox
            key={instance}
            username={username}
            voiceEnabled={voiceEnabled}
            chatId={activeId}
            initialTurns={turns}
            request={request}
            onReply={onReply}
            setBusy={setBusy}
            busy={busy}
          />
        )}
      </main>
    </div>
  );
}
