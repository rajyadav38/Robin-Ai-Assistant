import os

from datetime import datetime, timedelta, timezone

import google.generativeai as genai

from config import GEMINI_API_KEY


# =========================================
# GEMINI CONFIGURATION
# =========================================

genai.configure(api_key=GEMINI_API_KEY)


MODEL = os.getenv(
    "GEMINI_MODEL",
    "gemini-2.5-flash"
)


# =========================================
# ROBIN PERSONALITY
# =========================================

INSTRUCTIONS = (
    "You are Robin, a friendly voice assistant. "
    "Give clear, natural and concise answers. "
    "Prefer spoken plain text. "
    "You cannot control a device or execute commands. "
    "Never claim to have done something outside this chat."
)


model = genai.GenerativeModel(
    model_name=MODEL,
    system_instruction=INSTRUCTIONS,
)


# =========================================
# TIME COMMANDS
# =========================================

TIME_REQUESTS = {
    "time",
    "what time is it",
    "what time it is",
    "what time it it",
    "what is the time",
    "tell me the time",
    "current time",
    "what's the time",
}


# =========================================
# WEBSITE COMMANDS
# =========================================

LINKS = {
    "open spotify": "https://open.spotify.com/",
    "play music": "https://open.spotify.com/",
    "open youtube": "https://www.youtube.com/",
    "open whatsapp": "https://web.whatsapp.com/",
    "open google": "https://www.google.com/",
}


# =========================================
# AI RESPONSE
# =========================================

def ai_response(
    text: str,
    turns: list,
    utc_offset: int,
) -> str:

    command = " ".join(
        text.lower()
        .rstrip(" ?!.")
        .split()
    )


    # =====================================
    # LOCAL TIME
    # =====================================

    if command in TIME_REQUESTS:

        local_time = datetime.now(
            timezone(
                timedelta(minutes=utc_offset)
            )
        )

        return f"The time is {local_time:%I:%M %p}."


    # =====================================
    # WEBSITE LINKS
    # =====================================

    if command in LINKS:

        return LINKS[command]


    # =====================================
    # SYSTEM COMMANDS
    # =====================================

    if command in {
        "shutdown",
        "exit",
        "shut down",
    }:

        return (
            "I can't shut down your device "
            "from the browser."
        )


    if command in {
        "sleep",
        "stop listening",
    }:

        return (
            "The microphone is off. "
            "Tap it again when you're ready."
        )


    # =====================================
    # BUILD CONVERSATION MEMORY
    # =====================================

    history = []

    for turn in turns:

        history.append(
            {
                "role": "user",
                "parts": [
                    turn["question"]
                ],
            }
        )

        history.append(
            {
                "role": "model",
                "parts": [
                    turn["reply"]
                ],
            }
        )


    # =====================================
    # CREATE CHAT WITH USER'S HISTORY
    # =====================================

    chat = model.start_chat(
        history=history
    )


    # =====================================
    # GENERATE RESPONSE
    # =====================================

    result = chat.send_message(
        text,
        request_options={
            "timeout": 45
        },
    )


    reply = (result.text or "").strip()


    if not reply:

        raise ValueError(
            "No reply returned"
        )


    return reply