import { useState, useRef, useEffect } from "react";

import {
  Mic,
  ArrowUp,
  Square,
  AudioLines,
  Lightbulb,
  CalendarDays,
  PenLine,
  Copy,
  Check,
  LoaderCircle,
} from "lucide-react";

// =========================================
// WEBSITE SHORTCUTS
// =========================================

const shortcuts = {
  "https://open.spotify.com/": "Open Spotify",
  "https://www.youtube.com/": "Open YouTube",
  "https://web.whatsapp.com/": "Open WhatsApp",
  "https://www.google.com/": "Open Google",
};

function shortcut(message) {
  return Object.hasOwn(shortcuts, message) ? shortcuts[message] : null;
}

// =========================================
// CHAT COMPONENT
// =========================================

export default function ChatBox({
  username,
  voiceEnabled,
  chatId,
  initialTurns,
  request,
  onReply,
  busy,
  setBusy,
}) {
  // =========================================
  // LOAD PREVIOUS MESSAGES
  // =========================================

  const [messages, setMessages] = useState(() =>
    initialTurns.flatMap((turn) => [
      {
        text: turn.question,
        sender: "user",
      },
      {
        text: turn.reply,
        sender: "bot",
      },
    ]),
  );

  // =========================================
  // STATES
  // =========================================

  const [input, setInput] = useState("");

  const [typing, setTyping] = useState(false);

  const [listening, setListening] = useState(false);

  const [copied, setCopied] = useState(null);

  const [micError, setMicError] = useState("");

  // =========================================
  // REFERENCES
  // =========================================

  const lastTurn = useRef(initialTurns.at(-1)?.id ?? null);

  const mounted = useRef(false);

  const bottomRef = useRef(null);

  const inputRef = useRef(null);

  const recognitionRef = useRef(null);

  const voiceRef = useRef(voiceEnabled);

  const busyRef = useRef(false);

  // =========================================
  // UPDATE VOICE STATE
  // =========================================

  useEffect(() => {
    voiceRef.current = voiceEnabled;
  }, [voiceEnabled]);

  // =========================================
  // AUTO SCROLL
  // =========================================

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, typing]);

  // =========================================
  // CLEANUP
  // =========================================

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;

      recognitionRef.current?.abort();

      window.speechSynthesis?.cancel();
    };
  }, []);

  // =========================================
  // TEXT TO SPEECH
  // =========================================

  function speak(text) {
    if (!voiceRef.current || !window.speechSynthesis) {
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);

    utterance.rate = 1;

    utterance.pitch = 1;

    utterance.lang = "en-US";

    window.speechSynthesis.speak(utterance);
  }

  // =========================================
  // COPY MESSAGE
  // =========================================

  async function copyMessage(text, index) {
    try {
      await navigator.clipboard.writeText(text);

      setCopied(index);

      setTimeout(() => {
        setCopied(null);
      }, 2000);
    } catch {
      setMicError("Unable to copy. Please select the text manually.");
    }
  }

  // =========================================
  // SEND MESSAGE
  // =========================================

  async function sendMessage(text = input) {
    const message = text.trim();

    if (!mounted.current || !message || busyRef.current || busy) {
      return;
    }

    if (Array.from(message).length > 8000) {
      setMicError("Please keep your message under 8,001 characters.");

      return;
    }

    busyRef.current = true;

    setBusy(true);

    setTyping(true);

    setInput("");

    setMicError("");

    window.speechSynthesis?.cancel();

    // Display user message immediately

    setMessages((previous) => [
      ...previous,
      {
        text: message,
        sender: "user",
      },
    ]);

    try {
      // Send message to backend

      const result = await request("/chat", "POST", {
        text: message,

        chat_id: chatId,

        last_turn_id: lastTurn.current,

        utc_offset: -new Date().getTimezoneOffset(),
      });

      if (!mounted.current) return;

      // Update last saved message

      lastTurn.current = result.turn_id;

      // Update sidebar

      onReply(result.chat);

      // Display Robin's response

      setMessages((previous) => [
        ...previous,
        {
          text: result.reply,
          sender: "bot",
        },
      ]);

      // Speak response

      try {
        speak(shortcut(result.reply) || result.reply);
      } catch {
        setMicError("The reply is saved. Voice playback is unavailable.");
      }
    } catch (err) {
      if (!mounted.current) return;

      // Remove unsuccessful message

      setMessages((previous) => previous.slice(0, -1));

      // Restore the user's input

      setInput((draft) => draft || message);

      setMicError(err.message);
    } finally {
      busyRef.current = false;

      if (mounted.current) {
        setBusy(false);

        setTyping(false);
      }
    }
  }

  // =========================================
  // VOICE RECOGNITION
  // =========================================

  function startListening() {
    setMicError("");

    if (listening) {
      recognitionRef.current?.abort();

      setListening(false);

      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setMicError("Voice recognition is unavailable in this browser.");

      return;
    }

    window.speechSynthesis?.cancel();

    const recognition = new SpeechRecognition();

    recognitionRef.current = recognition;

    recognition.lang = "en-IN";

    recognition.continuous = false;

    recognition.interimResults = false;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;

      setListening(false);

      sendMessage(transcript);
    };

    recognition.onerror = (event) => {
      setListening(false);

      if (event.error === "aborted") {
        return;
      }

      setMicError(
        event.error === "not-allowed"
          ? "Please allow microphone access."
          : "I couldn't hear you. Please try again.",
      );
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      recognition.start();
    } catch {
      setListening(false);

      setMicError("Unable to start the microphone.");
    }
  }

  // =========================================
  // SUGGESTION CARDS
  // =========================================

  const suggestions = [
    {
      icon: Lightbulb,
      title: "Brainstorm ideas",
      prompt: "Help me brainstorm ideas for ",
    },
    {
      icon: CalendarDays,
      title: "Plan my day",
      prompt: "Help me plan my day. I need to ",
    },
    {
      icon: PenLine,
      title: "Write an email",
      prompt: "Write an email about ",
    },
  ];

  // =========================================
  // CHAT UI
  // =========================================

  return (
    <div className="chat-container">
      <div className="chat-messages">
        {/* Welcome Screen */}

        {messages.length === 0 && (
          <div className="welcome-screen">
            <div
              className={`ai-orb chat-orb ${listening ? "orb-listening" : ""}`}
            >
              <div className="orb-ring ring-one"></div>

              <div className="orb-ring ring-two"></div>

              <div className="orb-ring ring-three"></div>

              <AudioLines size={54} className="orb-icon" />
            </div>

            <h1>
              Hello, <span>{username.split(" ")[0]}</span>
            </h1>

            <p>What can I help you with today?</p>

            {/* Suggestions */}

            <div className="suggestions">
              {suggestions.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.title}
                    className="suggestion-card"
                    onClick={() => {
                      setInput(item.prompt);

                      inputRef.current?.focus();
                    }}
                  >
                    <Icon size={20} />

                    {item.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Messages */}

        <div className="messages-inner">
          {messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.sender}`}>
              {/* Robin Avatar */}

              {msg.sender === "bot" && (
                <div className="bot-avatar">
                  <AudioLines size={21} />
                </div>
              )}

              {/* Message Content */}

              <div className="message-content">
                <div className="message-bubble">
                  {msg.sender === "bot" && shortcut(msg.text) ? (
                    <a
                      href={msg.text}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        color: "var(--primary)",
                      }}
                    >
                      {shortcut(msg.text)} ↗
                    </a>
                  ) : (
                    msg.text
                  )}
                </div>

                {/* Copy Button */}

                {msg.sender === "bot" && (
                  <button
                    className="copy-btn"
                    onClick={() => copyMessage(msg.text, index)}
                    aria-label="Copy message"
                  >
                    {copied === index ? (
                      <Check size={16} />
                    ) : (
                      <Copy size={16} />
                    )}

                    {copied === index ? "Copied" : "Copy"}
                  </button>
                )}
              </div>
            </div>
          ))}

          {/* AI Typing Animation */}

          {typing && (
            <div className="message-row bot">
              <div className="bot-avatar">
                <AudioLines size={21} />
              </div>

              <div className="typing-indicator" role="status">
                <span></span>
                <span></span>
                <span></span>
                Robin is thinking...
              </div>
            </div>
          )}

          <div ref={bottomRef}></div>
        </div>
      </div>

      {/* Chat Input Section */}

      <div className="chat-input-section">
        {micError && (
          <p className="mic-error" role="alert">
            {micError}
          </p>
        )}

        <form
          className={`chat-input-area ${listening ? "listening-input" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();

            sendMessage();
          }}
        >
          {/* Message Input */}

          <input
            ref={inputRef}
            className="chat-input"
            placeholder={listening ? "Listening..." : "Ask Robin anything..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            readOnly={listening || busy}
            aria-label="Message Robin"
          />

          {/* Microphone */}

          <button
            type="button"
            className={`mic-btn ${listening ? "listening" : ""}`}
            onClick={startListening}
            disabled={typing || busy}
            aria-label={listening ? "Stop listening" : "Start listening"}
          >
            {listening ? <Square size={19} /> : <Mic size={21} />}
          </button>

          {/* Send Button */}

          <button
            type="submit"
            className="send-btn"
            disabled={!input.trim() || typing || listening || busy}
            aria-label="Send message"
          >
            {typing ? (
              <LoaderCircle size={21} className="spinner" />
            ) : (
              <ArrowUp size={23} />
            )}
          </button>
        </form>

        <p className="chat-footer">
          Robin can make mistakes. Check important information.
        </p>
      </div>
    </div>
  );
}
