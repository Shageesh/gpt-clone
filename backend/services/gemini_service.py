
from google import genai
import os

api_key = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=api_key) if api_key else None


def generate_reply(message):
    if not client:
        return "Gemini is not configured. Add GEMINI_API_KEY to backend/.env to enable AI replies."

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[message]
    )
    return getattr(response, "text", None) or "I could not generate a reply."


def stream_reply(message):
    if not client:
        yield "Gemini is not configured. Add GEMINI_API_KEY to backend/.env to enable AI replies."
        return

    response = client.models.generate_content_stream(
        model="gemini-2.5-flash",
        contents=[message]
    )

    for chunk in response:
        if hasattr(chunk, "text") and chunk.text:
            yield chunk.text
