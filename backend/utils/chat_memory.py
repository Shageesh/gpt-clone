import json
from redis_client import redis_client

def get_history(conversation_id):
    redis_key = f"chat:{conversation_id}"
    data = redis_client.lrange(redis_key, 0, -1)
    return [json.loads(x) for x in data]