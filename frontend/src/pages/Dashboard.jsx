import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  AudioLines,
  LogOut,
  Menu,
  X,
  MessageSquare,
  Volume2,
  VolumeX,
} from "lucide-react";

import ChatBox from "../components/ChatBox";

export default function Dashboard() {
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [history, setHistory] = useState([]);

  const username = localStorage.getItem("username") || "User";

  function handleLogout() {
    window.speechSynthesis?.cancel();

    localStorage.removeItem("token");
    localStorage.removeItem("username");

    navigate("/", { replace: true });
  }

  function toggleVoice() {
    if (voiceEnabled) {
      window.speechSynthesis?.cancel();
    }

    setVoiceEnabled(!voiceEnabled);
  }

  function goToMessage(id) {
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });

    setSidebarOpen(false);
  }

  return (
    <div className="app-layout">
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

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

        <div className="history-section">
          <h4>Recent questions</h4>

          {history.length === 0 ? (
            <p className="empty-history">Your questions will appear here.</p>
          ) : (
            [...history].reverse().map((item) => (
              <button
                className="history-item"
                key={item.id}
                onClick={() => goToMessage(item.id)}
              >
                <MessageSquare size={16} />

                <span>{item.text}</span>
              </button>
            ))
          )}
        </div>

        <div className="sidebar-bottom">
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

          <button className="logout-btn" onClick={handleLogout}>
            <LogOut size={18} />
            Log out
          </button>
        </div>
      </aside>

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

          <button
            className={`voice-toggle ${voiceEnabled ? "enabled" : ""}`}
            onClick={toggleVoice}
            aria-pressed={voiceEnabled}
          >
            {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}

            {voiceEnabled ? "Voice on" : "Voice off"}
          </button>
        </header>

        <ChatBox
          username={username}
          voiceEnabled={voiceEnabled}
          setHistory={setHistory}
        />
      </main>
    </div>
  );
}
