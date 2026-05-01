import React, { useState, useEffect, useRef } from "react";
import "./App.css";

const API_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";

function App() {
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: "assistant",
      content: "Hello! I'm your AI chatbot. How can I help you today?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [token, setToken] = useState(localStorage.getItem("chatbot_token") || "");
  const [user, setUser] = useState(localStorage.getItem("chatbot_user") ? JSON.parse(localStorage.getItem("chatbot_user")) : null);
  const [authError, setAuthError] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const saveAuth = (authToken, authUser) => {
    localStorage.setItem("chatbot_token", authToken);
    localStorage.setItem("chatbot_user", JSON.stringify(authUser));
    setToken(authToken);
    setUser(authUser);
  };

  const clearAuth = () => {
    localStorage.removeItem("chatbot_token");
    localStorage.removeItem("chatbot_user");
    setToken("");
    setUser(null);
  };

  const handleAuth = async (event) => {
    event.preventDefault();
    setAuthError(null);

    const endpoint = authMode === "login" ? "/api/login" : "/api/register";
    const body = authMode === "login" ? { email, password } : { username, email, password };

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      saveAuth(data.token, data.user);
      setAuthError(null);
      setEmail("");
      setPassword("");
      setUsername("");
      setMessages([
        {
          id: 1,
          role: "assistant",
          content: `Welcome ${data.user.username || data.user.email}! Ask me anything.`,
          timestamp: new Date(),
        },
      ]);
    } catch (err) {
      setAuthError(err.message || "Unable to authenticate.");
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();

    if (!input.trim()) return;

    const userMessage = input.trim();
    setInput("");
    setError(null);

    const userMsg = {
      id: messages.length + 1,
      role: "user",
      content: userMessage,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: userMessage }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to get response from chatbot");
      }

      const botMsg = {
        id: userMsg.id + 1,
        role: "assistant",
        content: data.reply,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setError(err.message || "An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    if (!window.confirm("Are you sure you want to clear the chat history?")) return;

    try {
      await fetch(`${API_URL}/api/clear`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      setMessages([
        {
          id: 1,
          role: "assistant",
          content: "Hello! I'm your AI chatbot. How can I help you today?",
          timestamp: new Date(),
        },
      ]);
      setError(null);
    } catch (err) {
      setError("Failed to clear chat history");
    }
  };

  const handleLogout = () => {
    clearAuth();
    setMessages([
      {
        id: 1,
        role: "assistant",
        content: "Logged out. You can continue as a guest or log in again.",
        timestamp: new Date(),
      },
    ]);
  };

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="sidebar-top">
          <button className="new-chat-btn" onClick={handleClear}>
            New chat
          </button>
          <div className="conversation-list">
            <button className="conversation-item active">AI Chatbot</button>
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="account-panel">
            <div className="account-avatar">
              {(user?.username || user?.email || "G").charAt(0).toUpperCase()}
            </div>
            <div className="account-copy">
              <span>{user ? user.username || user.email : "Guest mode"}</span>
              <small>{user ? user.email : "Local session"}</small>
            </div>
          </div>
          {user && (
            <button className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          )}
        </div>
      </aside>

      <main className="chatbot-wrapper">
        <header className="chat-header">
          <div className="header-title">
            <h1>AI Chatbot</h1>
            <span className="status-indicator">Online</span>
          </div>
          <button className="clear-btn" onClick={handleClear}>
            Clear chat
          </button>
        </header>

        {!user && (
          <div className="auth-section">
            <div className="auth-tabs">
              <button
                className={authMode === "login" ? "active" : ""}
                onClick={() => setAuthMode("login")}
              >
                Login
              </button>
              <button
                className={authMode === "register" ? "active" : ""}
                onClick={() => setAuthMode("register")}
              >
                Sign Up
              </button>
            </div>
            <form className="auth-form" onSubmit={handleAuth}>
              {authMode === "register" && (
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  className="auth-input"
                />
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="auth-input"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="auth-input"
              />
              <button type="submit" className="auth-submit">
                {authMode === "login" ? "Login" : "Sign Up"}
              </button>
              <button
                type="button"
                className="guest-submit"
                onClick={() => {
                  clearAuth();
                  setAuthError(null);
                }}
              >
                Continue as guest
              </button>
              {authError && <div className="auth-error">{authError}</div>}
            </form>
          </div>
        )}
        <div className="messages-container">
          {messages.map((msg) => (
            <div key={msg.id} className={`message-wrapper ${msg.role}`}>
              <div className="message-avatar">
                {msg.role === "user" ? "U" : "AI"}
              </div>
              <div className={`message ${msg.role}`}>
                <div className="message-content">{msg.content}</div>
                <span className="message-time">
                  {msg.timestamp.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            </div>
          ))}

          {loading && (
            <div className="message-wrapper assistant">
              <div className="message-avatar">AI</div>
              <div className="message assistant loading">
                <div className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="message-wrapper error">
              <div className="message error">
                <div className="message-content">Warning: {error}</div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <form className="input-form" onSubmit={sendMessage}>
          <div className="input-wrapper">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message AI Chatbot"
              className="message-input"
              disabled={loading}
              rows="1"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(e);
                }
              }}
            />
            <button
              type="submit"
              className="send-btn"
              disabled={loading || !input.trim()}
              title="Send message (Enter)"
            >
              ↑
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default App;
