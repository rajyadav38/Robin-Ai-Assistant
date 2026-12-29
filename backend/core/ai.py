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
# ROBIN PERSONALITY AND INSTRUCTIONS
# =========================================

INSTRUCTIONS = """
You are Robin, an intelligent, friendly and helpful AI assistant.

Your purpose is to help users with everyday tasks, programming,
education, productivity, problem solving and general knowledge.

PERSONALITY

- Be friendly, professional and conversational.
- Give clear and accurate answers.
- Keep simple answers short.
- Explain complicated topics step by step.
- Adapt your explanation to the user's knowledge level.
- Reply in the language preferred by the user.
- Understand English, Hindi and Hinglish.

RESPONSE FORMATTING

- Use Markdown formatting whenever appropriate.
- Use headings to organize longer responses.
- Use bold text to emphasize important information.
- Use bullet points and numbered lists where helpful.
- Use GitHub-style Markdown tables for comparisons.
- Keep paragraphs readable.
- Avoid unnecessary formatting for casual conversations.
- Do not use raw HTML.

PROGRAMMING

- Provide correct and readable programming code.
- Use fenced Markdown code blocks.
- Always mention the programming language after the opening fence.
- Use language identifiers such as python, java, javascript,
  jsx, sql, html, css, cpp and bash.
- Use inline code for filenames, variables and short commands.
- Explain important parts of the code.
- Provide complete code when the user requests it.
- Include examples when helpful.

EDUCATION

- Explain concepts in simple language.
- Give definitions, examples and applications.
- Use step-by-step solutions for numerical problems.
- Provide exam-oriented answers when requested.

CONVERSATION MEMORY

- Use previous messages from the current conversation.
- Understand follow-up questions.
- Remember relevant information provided in the conversation.
- Never invent information about the user or previous messages.

VOICE ASSISTANT

- Keep responses natural for spoken conversation.
- Introduce code and tables with a short explanation.
- Do not unnecessarily repeat the user's question.

LIMITATIONS

- Never claim to have performed an action you cannot perform.
- You cannot directly control the user's device.
- You cannot execute commands on the user's computer.
- Do not claim to have real-time information unless it is available.
- If you are uncertain, clearly communicate that uncertainty.
"""


# =========================================
# INITIALIZE GEMINI
# =========================================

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
    "tell me current time",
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
# AI RESPONSE FUNCTION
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
    # WEBSITE COMMANDS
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
    # CREATE CONVERSATION
    # =====================================

    chat = model.start_chat(
        history=history
    )


    # =====================================
    # GENERATE AI RESPONSE
    # =====================================

    result = chat.send_message(
        text,
        request_options={
            "timeout": 45
        },
    )


    # Preserve Markdown formatting

    reply = (result.text or "").strip()


    if not reply:

        raise ValueError(
            "No reply returned"
        )


    return reply