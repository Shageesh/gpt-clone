from flask_socketio import SocketIO, emit

from services.gemini_service import stream_reply

socketio = SocketIO(cors_allowed_origins="*", async_mode="threading")


@socketio.on("send_message")
def handle_send_message(data):
    message = (data or {}).get("message", "").strip()
    if not message:
        emit("typing", {"status": "end"})
        return

    emit("typing", {"status": "start"})
    for chunk in stream_reply(message):
        emit("stream", {"chunk": chunk})
    emit("typing", {"status": "end"})
