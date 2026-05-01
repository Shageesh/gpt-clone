import { useState, useEffect } from "react";
import socket from "./socket";

export default function ChatBox() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [currentReply, setCurrentReply] = useState("");

  useEffect(() => {
    socket.on("stream", (data) => {
      setCurrentReply(prev => prev + data.chunk);
    });

    socket.on("typing", (data) => {
      if (data.status === "end") {
        setMessages(prev => [
          ...prev,
          { role: "assistant", content: currentReply }
        ]);
        setCurrentReply("");
      }
    });

    return () => {
      socket.off("stream");
      socket.off("typing");
    };
  }, [currentReply]);

  const sendMessage = () => {
    socket.emit("send_message", {
      user_id: 1,
      conversation_id: 1,
      message: input
    });

    setMessages([...messages, { role: "user", content: input }]);
    setInput("");
  };

  return (
    <div>
      {messages.map((m, i) => (
        <div key={i}>{m.role}: {m.content}</div>
      ))}

      <div>{currentReply}</div>

      <input value={input} onChange={(e) => setInput(e.target.value)} />
      <button onClick={sendMessage}>Send</button>
    </div>
  );
}
