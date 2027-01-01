import { memo, useEffect, useRef, useState } from "react";

import ReactMarkdown from "react-markdown";

import remarkGfm from "remark-gfm";

import rehypeHighlight from "rehype-highlight";

import "highlight.js/styles/github-dark.css";

import "./RobinReply.css";

import {
  AudioLines,
  ArrowUp,
  CalendarDays,
  Check,
  Copy,
  Lightbulb,
  LoaderCircle,
  Mic,
  PenLine,
  Square,
} from "lucide-react";

// =========================================
// WEBSITE SHORTCUTS
// =========================================

const shortcuts = new Map([
  ["https://open.spotify.com/", "Open Spotify"],
  ["https://www.youtube.com/", "Open YouTube"],
  ["https://web.whatsapp.com/", "Open WhatsApp"],
  ["https://www.google.com/", "Open Google"],
]);

// =========================================
// SUGGESTION CARDS
// =========================================

const suggestions = [
  [Lightbulb, "Brainstorm ideas", "Help me brainstorm ideas for "],
  [CalendarDays, "Plan my day", "Help me plan my day. I need to "],
  [PenLine, "Write an email", "Write an email about "],
];

// =========================================
// COPY BUTTON COMPONENT
// =========================================

function CopyButton({ label, getText }) {
  const [status, setStatus] = useState("");

  const timer = useRef(null);

  useEffect(() => {
    return () => {
      clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(getText());

      setStatus("Copied");
    } catch {
      setStatus("Select and copy manually");
    }

    clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      setStatus("");
    }, 2200);
  }

  return (
    <button
      type="button"
      className="copy-btn"
      onClick={copy}
      aria-live="polite"
    >
      {status === "Copied" ? <Check size={15} /> : <Copy size={15} />}

      {status || label}
    </button>
  );
}

// =========================================
// CODE BLOCK COMPONENT
// =========================================

function CodeBlock({ node, children }) {
  const pre = useRef(null);

  const classes = node.children[0]?.properties?.className || [];

  const classText = Array.isArray(classes)
    ? classes.join(" ")
    : String(classes);

  const language = classText.match(/language-([^\s]+)/)?.[1] || "code";

  return (
    <div className="robin-code">
      {/* Code Header */}

      <div className="robin-code-header">
        <span>{language}</span>

        <CopyButton
          label="Copy code"
          getText={() => pre.current.textContent.replace(/\n$/, "")}
        />
      </div>

      {/* Highlighted Code */}

      <pre ref={pre} tabIndex={0}>
        {children}
      </pre>
    </div>
  );
}

// =========================================
// MARKDOWN COMPONENT CONFIGURATION
// =========================================

const components = {
  pre: CodeBlock,

  table: ({ children }) => (
    <div className="robin-table" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),

  a: ({ href, children }) =>
    /^https?:\/\//i.test(href || "") ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),

  img: ({ alt }) => <span>{alt || ""}</span>,
};

// =========================================
// FORMATTED AI RESPONSE
// =========================================

const Reply = memo(function Reply({ text }) {
  return (
    <div className="robin-reply">
      {shortcuts.has(text) ? (
        <a href={text} target="_blank" rel="noopener noreferrer">
          {shortcuts.get(text)} ↗
        </a>
      ) : (
        <ReactMarkdown
          skipHtml
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight]}
          components={components}
        >
          {text}
        </ReactMarkdown>
      )}
    </div>
  );
});

// =========================================
// MAIN CHAT COMPONENT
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
  // LOAD PREVIOUS CONVERSATIONS
  // =========================================

  const [messages, setMessages] = useState(() =>
    initialTurns.flatMap((turn) => [
      {
        sender: "user",
        text: turn.question,
      },
      {
        sender: "bot",
        text: turn.reply,
      },
    ]),
  );

  // =========================================
  // STATES
  // =========================================

  const [input, setInput] = useState("");

  const [typing, setTyping] = useState(false);

  const [listening, setListening] = useState(false);

  const [error, setError] = useState("");

  // =========================================
  // REFERENCES
  // =========================================

  const lastTurn = useRef(initialTurns.at(-1)?.id ?? null);

  const inputRef = useRef(null);

  const bottom = useRef(null);

  const latest = useRef(null);

  const mic = useRef(null);

  const mounted = useRef(false);

  const sending = useRef(false);

  const speakNext = useRef(false);

  // =========================================
  // INITIALIZATION AND CLEANUP
  // =========================================

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;

      mic.current?.abort();

      window.speechSynthesis?.cancel();
    };
  }, []);

  // =========================================
  // AUTO SCROLL
  // =========================================

  useEffect(() => {
    bottom.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, typing]);

  // =========================================
  // SMART TEXT TO SPEECH
  // =========================================

  useEffect(() => {
    if (!speakNext.current) return;

    speakNext.current = false;

    if (!voiceEnabled || !window.speechSynthesis || !latest.current) {
      return;
    }

    const content = latest.current.cloneNode(true);

    // Remove code blocks and tables from speech

    content.querySelectorAll(".robin-code, .robin-table").forEach((element) => {
      element.remove();
    });

    // Add spaces between formatted sections

    content
      .querySelectorAll("p, h1, h2, h3, h4, li, blockquote")
      .forEach((element) => {
        element.append(" ");
      });

    content.querySelectorAll("br").forEach((element) => {
      element.replaceWith(" ");
    });

    const spoken = content.textContent.replace(/\s+/g, " ").trim();

    const voice = new SpeechSynthesisUtterance(
      spoken || "Your answer is on screen.",
    );

    voice.lang = "en-US";

    voice.rate = 1;

    voice.pitch = 1;

    window.speechSynthesis.cancel();

    window.speechSynthesis.speak(voice);
  }, [messages, voiceEnabled]);

  // =========================================
  // SEND MESSAGE
  // =========================================

  async function sendMessage(value = input) {
    const text = value.trim();

    if (!mounted.current || busy || sending.current || !text) {
      return;
    }

    if (Array.from(text).length > 8000) {
      setError("Use 8,000 characters or fewer.");

      return;
    }

    sending.current = true;

    setBusy(true);

    setTyping(true);

    setError("");

    setInput("");

    window.speechSynthesis?.cancel();

    // Display user message

    setMessages((list) => [
      ...list,
      {
        sender: "user",
        text,
      },
    ]);

    try {
      // Send request to FastAPI

      const result = await request("/chat", "POST", {
        text,

        chat_id: chatId,

        last_turn_id: lastTurn.current,

        utc_offset: -new Date().getTimezoneOffset(),
      });

      if (!mounted.current) return;

      // =========================================
      // HANDLE NORMAL CHAT AND MEMORY COMMANDS
      // =========================================

      if (!result.memory_action) {
        // Update conversation memory

        lastTurn.current = result.turn_id;

        // Update saved conversations

        onReply(result.chat);
      }

      // Enable speech for both types of responses

      speakNext.current = true;

      // Display Robin's response

      setMessages((list) => [
        ...list,
        {
          sender: "bot",
          text: result.reply,
        },
      ]);
    } catch (err) {
      if (!mounted.current) return;

      // Remove failed message

      setMessages((list) => list.slice(0, -1));

      // Restore input

      setInput(text);

      setError(err.message);
    } finally {
      sending.current = false;

      if (mounted.current) {
        setBusy(false);

        setTyping(false);
      }
    }
  }

  // =========================================
  // VOICE RECOGNITION
  // =========================================

  function toggleMic() {
    setError("");

    if (listening) {
      mic.current?.abort();

      setListening(false);

      return;
    }

    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!Recognition) {
      setError("Voice recognition is unavailable in this browser.");

      return;
    }

    window.speechSynthesis?.cancel();

    const recognition = new Recognition();

    mic.current = recognition;

    recognition.lang = "en-IN";

    recognition.continuous = false;

    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;

      setListening(false);

      sendMessage(transcript);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.onerror = (event) => {
      setListening(false);

      if (event.error === "aborted") {
        return;
      }

      setError(
        event.error === "not-allowed"
          ? "Please allow microphone access."
          : "I couldn't hear you. Please try again.",
      );
    };

    try {
      recognition.start();

      setListening(true);
    } catch {
      setListening(false);

      setError("Unable to start the microphone.");
    }
  }

  // =========================================
  // CHAT USER INTERFACE
  // =========================================

  return (
    <div className="chat-container">
      <div className="chat-messages">
        {/* Welcome Screen */}

        {!messages.length && (
          <div className="welcome-screen">
            <div
              className={
                "ai-orb chat-orb " + (listening ? "orb-listening" : "")
              }
            >
              <div className="orb-ring ring-one" />

              <div className="orb-ring ring-two" />

              <div className="orb-ring ring-three" />

              <AudioLines size={54} className="orb-icon" />
            </div>

            <h1>
              Hello, <span>{username.split(" ")[0]}</span>
            </h1>

            <p>What can I help you with today?</p>

            {/* Suggestion Cards */}

            <div className="suggestions">
              {suggestions.map((item) => {
                const [Icon, title, prompt] = item;

                return (
                  <button
                    className="suggestion-card"
                    key={title}
                    onClick={() => {
                      setInput(prompt);

                      inputRef.current?.focus();
                    }}
                  >
                    <Icon size={20} />

                    {title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Messages */}

        <div className="messages-inner">
          {messages.map((msg, index) => (
            <div className={"message-row " + msg.sender} key={index}>
              {/* Robin Avatar */}

              {msg.sender === "bot" && (
                <div className="bot-avatar">
                  <AudioLines size={21} />
                </div>
              )}

              {/* Message Content */}

              <div className="message-content">
                <div
                  className="message-bubble"
                  ref={index === messages.length - 1 ? latest : null}
                >
                  {msg.sender === "bot" ? <Reply text={msg.text} /> : msg.text}
                </div>

                {/* Copy Entire AI Response */}

                {msg.sender === "bot" && (
                  <CopyButton label="Copy reply" getText={() => msg.text} />
                )}
              </div>
            </div>
          ))}

          {/* Robin Thinking Animation */}

          {typing && (
            <div className="message-row bot">
              <div className="bot-avatar">
                <AudioLines size={21} />
              </div>

              <div className="typing-indicator" role="status">
                <span />
                <span />
                <span />
                Robin is thinking...
              </div>
            </div>
          )}

          <div ref={bottom} />
        </div>
      </div>

      {/* Chat Input Section */}

      <div className="chat-input-section">
        {error && (
          <p className="mic-error" role="alert">
            {error}
          </p>
        )}

        <form
          className={"chat-input-area " + (listening ? "listening-input" : "")}
          onSubmit={(event) => {
            event.preventDefault();

            sendMessage();
          }}
        >
          {/* Message Input */}

          <input
            ref={inputRef}
            className="chat-input"
            placeholder={listening ? "Listening..." : "Ask Robin anything..."}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            readOnly={listening || busy}
            aria-label="Message Robin"
          />

          {/* Microphone Button */}

          <button
            type="button"
            className={"mic-btn " + (listening ? "listening" : "")}
            onClick={toggleMic}
            disabled={typing || busy}
            aria-label={listening ? "Stop listening" : "Start listening"}
          >
            {listening ? <Square size={19} /> : <Mic size={19} />}
          </button>

          {/* Send Button */}

          <button
            type="submit"
            className="send-btn"
            aria-label="Send message"
            disabled={!input.trim() || typing || listening || busy}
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
