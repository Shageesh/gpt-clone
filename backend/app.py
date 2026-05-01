from datetime import datetime, timedelta, timezone
import os

import jwt
from flask import Flask, jsonify, request
from flask_cors import CORS
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from database import Base, SessionLocal, engine
from models import Conversation, Message, User
from routes.conversation import bp as convo_bp
from services.gemini_service import generate_reply
from socket_events import socketio

JWT_SECRET = os.getenv("JWT_SECRET", "change-me")
JWT_ALGORITHM = "HS256"

app = Flask(__name__)
CORS(app)
Base.metadata.create_all(bind=engine)


def repair_legacy_sqlite_schema():
    if not engine.url.drivername.startswith("sqlite"):
        return

    inspector = inspect(engine)
    if "messages" not in inspector.get_table_names():
        return

    message_columns = {column["name"] for column in inspector.get_columns("messages")}
    statements = []
    if "conversation_id" not in message_columns:
        statements.append("ALTER TABLE messages ADD COLUMN conversation_id INTEGER")
    if "timestamp" not in message_columns:
        statements.append("ALTER TABLE messages ADD COLUMN timestamp DATETIME")

    if not statements:
        return

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


repair_legacy_sqlite_schema()

app.register_blueprint(convo_bp)
socketio.init_app(app)


def make_token(user):
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def user_payload(user):
    return {"id": user.id, "username": user.username, "email": user.email}


def get_current_user(db):
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None

    token = header.removeprefix("Bearer ").strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None

    user_id = payload.get("sub")
    return db.get(User, int(user_id)) if user_id else None


def get_or_create_conversation(db, user):
    if not user:
        return None

    conversation = (
        db.query(Conversation)
        .filter_by(user_id=user.id)
        .order_by(Conversation.id.desc())
        .first()
    )
    if conversation:
        return conversation

    conversation = Conversation(user_id=user.id, title="New Chat")
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.post("/api/register")
def register():
    data = request.get_json() or {}
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not username or not email or not password:
        return jsonify({"error": "Username, email, and password are required"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400

    db = SessionLocal()
    try:
        user = User(
            username=username,
            email=email,
            password_hash=generate_password_hash(password),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return jsonify({"token": make_token(user), "user": user_payload(user)}), 201
    except IntegrityError:
        db.rollback()
        return jsonify({"error": "An account with this email already exists"}), 409
    finally:
        db.close()


@app.post("/api/login")
def login():
    data = request.get_json() or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    db = SessionLocal()
    try:
        user = db.query(User).filter_by(email=email).first()
        if not user or not check_password_hash(user.password_hash, password):
            return jsonify({"error": "Invalid email or password"}), 401

        return jsonify({"token": make_token(user), "user": user_payload(user)})
    finally:
        db.close()


@app.post("/api/chat")
def chat():
    data = request.get_json() or {}
    user_message = (data.get("message") or "").strip()
    if not user_message:
        return jsonify({"message": "Message is required"}), 400

    db = SessionLocal()
    try:
        user = get_current_user(db)
        conversation = get_or_create_conversation(db, user)

        if conversation:
            db.add(Message(conversation_id=conversation.id, role="user", content=user_message))
            db.commit()

        reply = generate_reply(user_message)

        if conversation:
            db.add(Message(conversation_id=conversation.id, role="assistant", content=reply))
            db.commit()

        return jsonify({"reply": reply})
    except Exception as exc:
        db.rollback()
        return jsonify({"message": f"Chat service failed: {exc}"}), 500
    finally:
        db.close()


@app.post("/api/clear")
def clear_chat():
    db = SessionLocal()
    try:
        user = get_current_user(db)
        if user:
            conversations = db.query(Conversation).filter_by(user_id=user.id).all()
            conversation_ids = [conversation.id for conversation in conversations]
            if conversation_ids:
                db.query(Message).filter(Message.conversation_id.in_(conversation_ids)).delete(
                    synchronize_session=False
                )
                db.query(Conversation).filter(Conversation.id.in_(conversation_ids)).delete(
                    synchronize_session=False
                )
                db.commit()
        return jsonify({"message": "Chat history cleared"})
    finally:
        db.close()


if __name__ == "__main__":
    debug = os.getenv("FLASK_DEBUG", "").lower() in {"1", "true", "yes"}
    app.run(
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "5000")),
        debug=debug,
        use_reloader=False,
    )
