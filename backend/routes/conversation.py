from flask import Blueprint, jsonify, request

from database import SessionLocal
from models import Conversation

bp = Blueprint("conversation", __name__, url_prefix="/api/conversation")


@bp.route("/create", methods=["POST"])
def create_conversation():
    db = SessionLocal()
    try:
        data = request.get_json() or {}
        user_id = data.get("user_id")

        convo = Conversation(user_id=user_id, title="New Chat")
        db.add(convo)
        db.commit()
        db.refresh(convo)

        return jsonify({"conversation_id": convo.id})
    finally:
        db.close()


@bp.route("/list", methods=["GET"])
def list_conversations():
    db = SessionLocal()
    try:
        user_id = request.args.get("user_id")
        conversations = db.query(Conversation).filter_by(user_id=user_id).all()

        return jsonify([
            {"id": conversation.id, "title": conversation.title}
            for conversation in conversations
        ])
    finally:
        db.close()
