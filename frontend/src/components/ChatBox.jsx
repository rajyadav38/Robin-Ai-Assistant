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

const API_URL = import.meta.env.DEV
  ? "http://127.0.0.1:8000"
  : "https://robin-ai-assistant.onrender.com";

export default function ChatBox({ username, voiceEnabled, setHistory }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [copied, setCopied] = useState(null);
  const [micError, setMicError] = useState("");

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceRef = useRef(voiceEnabled);
  const busyRef = useRef(false);

  useEffect(() => {
    voiceRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, typing]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function speak(text) {
    if (!voiceRef.current || !window.speechSynthesis) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);

    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.lang = "en-US";

    window.speechSynthesis.speak(utterance);
  }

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

  async function sendMessage(text = input) {
    const message = text.trim();

    if (!message || busyRef.current) return;

    busyRef.current = true;

    const id = `message-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      {
        id,
        text: message,
        sender: "user",
      },
    ]);

    setHistory((prev) => [
      ...prev,
      {
        id,
        text: message,
      },
    ]);

    setInput("");
    setMicError("");
    setTyping(true);

    window.speechSynthesis?.cancel();

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 90000);

    try {
      let reply;

      const command = message.toLowerCase().replace(/[?!.]/g, "").trim();

      // Local time command

      if (
        [
          "what time is it",
          "what time it is",
          "what is the time",
          "tell me the time",
          "current time",
          "time",
        ].includes(command)
      ) {
        const time = new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });

        reply = `The time is ${time}.`;
      } else {
        const res = await fetch(`${API_URL}/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: message,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error("Server error");
        }

        const data = await res.json();

        if (!data.reply) {
          throw new Error("Empty response");
        }

        reply = data.reply;
      }

      setMessages((prev) => [
        ...prev,
        {
          text: reply,
          sender: "bot",
        },
      ]);

      speak(reply);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          text:
            err.name === "AbortError"
              ? "That took too long. Please try again."
              : "I couldn't connect to the server. Please try again.",
          sender: "bot",
          error: true,
        },
      ]);
    } finally {
      clearTimeout(timeout);
      setTyping(false);
      busyRef.current = false;
    }
  }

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

      if (event.error === "aborted") return;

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

  return (
    <div className="chat-container">
      <div className="chat-messages">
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

        <div className="messages-inner">
          {messages.map((msg, index) => (
            <div
              key={index}
              id={msg.id}
              className={`message-row ${msg.sender}`}
            >
              {msg.sender === "bot" && (
                <div className="bot-avatar">
                  <AudioLines size={21} />
                </div>
              )}

              <div className="message-content">
                <div
                  className={`message-bubble ${
                    msg.error ? "message-error" : ""
                  }`}
                >
                  {msg.text}
                </div>

                {msg.sender === "bot" && !msg.error && (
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
          <input
            ref={inputRef}
            className="chat-input"
            placeholder={listening ? "Listening..." : "Ask Robin anything..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            readOnly={listening}
            aria-label="Message Robin"
          />

          <button
            type="button"
            className={`mic-btn ${listening ? "listening" : ""}`}
            onClick={startListening}
            disabled={typing}
            aria-label={listening ? "Stop listening" : "Start listening"}
          >
            {listening ? <Square size={19} /> : <Mic size={21} />}
          </button>

          <button
            type="submit"
            className="send-btn"
            disabled={!input.trim() || typing || listening}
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
