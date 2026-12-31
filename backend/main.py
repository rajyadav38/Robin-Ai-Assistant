import secrets

from contextlib import contextmanager
from hashlib import sha256

import bcrypt
import mysql.connector

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from pydantic import BaseModel, Field, field_validator

from core.ai import ai_response
from db import get_db


app = FastAPI()


# =========================================
# CORS CONFIGURATION
# =========================================

app.add_middleware(
    CORSMiddleware,

    allow_origins=[
        "https://robin-ai-assistant.vercel.app",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],

    allow_methods=[
        "GET",
        "POST",
        "PATCH",
        "DELETE",
    ],

    allow_headers=[
        "Content-Type",
        "Authorization",
    ],
)


# =========================================
# RESPONSE SECURITY
# =========================================

@app.middleware("http")
async def private_responses(request: Request, call_next):

    response = await call_next(request)

    response.headers["Cache-Control"] = "private, no-store"

    return response


# =========================================
# ERROR HANDLING
# =========================================

@app.exception_handler(HTTPException)
async def request_error(request, exc):

    return JSONResponse(
        {"error": exc.detail},
        status_code=exc.status_code,
    )


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):

    return JSONResponse(
        {"error": "Check the fields and try again."},
        status_code=422,
    )


@app.exception_handler(mysql.connector.Error)
async def database_error(request, exc):

    return JSONResponse(
        {
            "error": (
                "Robin couldn't access your saved data. "
                "Please try again."
            )
        },
        status_code=503,
    )


# =========================================
# SESSION CONFIGURATION
# =========================================

# Session expires after 7 days

LIFETIME = 7 * 24 * 60 * 60


def token_from(request: Request):

    scheme, _, token = request.headers.get(
        "Authorization", ""
    ).partition(" ")

    if (
        scheme.lower() != "bearer"
        or not token
        or len(token) > 128
    ):

        raise HTTPException(
            401,
            "Please sign in to continue."
        )

    return token


def digest(token: str) -> bytes:

    return sha256(token.encode()).digest()


# =========================================
# DATABASE CONNECTION
# =========================================

@contextmanager
def database():

    conn, cur = get_db()

    try:

        yield cur

        conn.commit()

    except Exception:

        conn.rollback()

        raise

    finally:

        cur.close()
        conn.close()


# =========================================
# AUTHENTICATION VERIFICATION
# =========================================

@contextmanager
def authenticated(request: Request):

    token = token_from(request)

    with database() as cur:

        cur.execute(
            """
            SELECT u.id, u.username

            FROM robin_sessions s

            JOIN users u
            ON u.id = s.user_id

            WHERE s.token_hash = %s

            AND s.expires_at > UTC_TIMESTAMP()
            """,
            (digest(token),),
        )

        user = cur.fetchone()

        if not user:

            raise HTTPException(
                401,
                "Your session ended. Please sign in again."
            )

        yield cur, user


# =========================================
# VERIFY CHAT OWNERSHIP
# =========================================

def owned_chat(cur, user_id, chat_id, *, lock=False):

    cur.execute(
        """
        SELECT id, title

        FROM robin_chats

        WHERE id = %s AND user_id = %s
        """
        + (" FOR UPDATE" if lock else ""),

        (chat_id, user_id),
    )

    chat = cur.fetchone()

    if not chat:

        raise HTTPException(
            404,
            "Conversation unavailable. Refresh your chats."
        )

    return chat


# =========================================
# GET PREVIOUS MESSAGES FOR AI MEMORY
# =========================================

def recent_turns(cur, chat_id):

    cur.execute(
        """
        SELECT id, question, reply

        FROM robin_turns

        WHERE chat_id = %s

        ORDER BY id DESC

        LIMIT 10
        """,
        (chat_id,),
    )

    return list(reversed(cur.fetchall()))


# =========================================
# PREVENT CONFLICTING CHAT UPDATES
# =========================================

def check_version(expected, actual):

    if expected != actual:

        raise HTTPException(
            409,
            "This chat changed in another tab. Refresh before sending."
        )


# =========================================
# SAVE CONVERSATION
# =========================================

def save_turn(request, message, reply):

    with authenticated(request) as (cur, user):

        # Create a new conversation

        if message.chat_id is None:

            title = " ".join(message.text.split())

            if len(title) > 54:

                title = title[:53].rstrip() + "…"

            cur.execute(
                """
                INSERT INTO robin_chats
                (user_id, title, updated_at)

                VALUES (%s, %s, UTC_TIMESTAMP(6))
                """,
                (user["id"], title),
            )

            chat = {
                "id": cur.lastrowid,
                "title": title
            }

        # Continue an existing conversation

        else:

            chat = owned_chat(
                cur,
                user["id"],
                message.chat_id,
                lock=True,
            )

            cur.execute(
                """
                SELECT id

                FROM robin_turns

                WHERE chat_id = %s

                ORDER BY id DESC

                LIMIT 1

                FOR UPDATE
                """,
                (chat["id"],),
            )

            latest = cur.fetchone()

            check_version(
                message.last_turn_id,
                latest["id"] if latest else None,
            )

            cur.execute(
                """
                UPDATE robin_chats

                SET updated_at = UTC_TIMESTAMP(6)

                WHERE id = %s AND user_id = %s
                """,
                (chat["id"], user["id"]),
            )

        # Save question and answer

        cur.execute(
            """
            INSERT INTO robin_turns
            (chat_id, question, reply, created_at)

            VALUES (%s, %s, %s, UTC_TIMESTAMP(6))
            """,
            (
                chat["id"],
                message.text,
                reply,
            ),
        )

        return {
            "chat": chat,
            "turn_id": cur.lastrowid,
            "reply": reply,
        }


# =========================================
# REQUEST MODELS
# =========================================

class Credentials(BaseModel):

    email: str = Field(
        min_length=3,
        max_length=255
    )

    password: str = Field(
        min_length=1,
        max_length=72
    )

    @field_validator("email")
    @classmethod
    def clean_email(cls, value):

        email = value.strip()

        name, sep, host = email.partition("@")

        if (
            not name
            or not sep
            or not host
            or "@" in host
            or any(c.isspace() for c in email)
        ):

            raise ValueError("Invalid email")

        return email

    @field_validator("password")
    @classmethod
    def password_limit(cls, value):

        if len(value.encode()) > 72:

            raise ValueError(
                "Password exceeds bcrypt limit"
            )

        return value


class Signup(Credentials):

    username: str = Field(
        min_length=1,
        max_length=100
    )


class Title(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=100
    )


class Message(BaseModel):

    text: str = Field(
        min_length=1,
        max_length=8000
    )

    chat_id: int | None = Field(
        default=None,
        gt=0,
        le=4294967295,
    )

    last_turn_id: int | None = Field(
        default=None,
        gt=0,
        le=4294967295,
    )

    utc_offset: int = Field(
        default=0,
        ge=-840,
        le=840,
    )


# =========================================
# HOME ROUTE
# =========================================

@app.get("/")
def home():

    return {
        "status": "Robin backend running"
    }


# =========================================
# SIGNUP
# =========================================

@app.post("/signup", status_code=201)
def signup(data: Signup):

    if not data.username.strip() or len(data.password) < 6:

        raise HTTPException(
            422,
            "Enter a name and at least 6 password characters."
        )

    hashed = bcrypt.hashpw(
        data.password.encode(),
        bcrypt.gensalt(),
    ).decode()

    try:

        with database() as cur:

            cur.execute(
                """
                INSERT INTO users
                (username, email, password)

                VALUES (%s, %s, %s)
                """,
                (
                    data.username.strip(),
                    data.email,
                    hashed,
                ),
            )

    except mysql.connector.IntegrityError as exc:

        if exc.errno == 1062:

            raise HTTPException(
                409,
                "Account already exists. Please log in."
            ) from None

        raise

    return {
        "message": "User created"
    }


# =========================================
# LOGIN
# =========================================

@app.post("/login")
def login(data: Credentials):

    with database() as cur:

        cur.execute(
            """
            SELECT id, username, password

            FROM users

            WHERE email = %s
            """,
            (data.email,),
        )

        user = cur.fetchone()

    if not user or not bcrypt.checkpw(
        data.password.encode(),
        user["password"].encode(),
    ):

        raise HTTPException(
            401,
            "Invalid email or password."
        )

    token = secrets.token_urlsafe(32)

    with database() as cur:

        cur.execute(
            """
            DELETE FROM robin_sessions

            WHERE expires_at <= UTC_TIMESTAMP()
            """
        )

        cur.execute(
            """
            INSERT INTO robin_sessions
            (token_hash, user_id, expires_at)

            VALUES (
                %s,
                %s,
                TIMESTAMPADD(
                    SECOND,
                    %s,
                    UTC_TIMESTAMP()
                )
            )
            """,
            (
                digest(token),
                user["id"],
                LIFETIME,
            ),
        )

    return {
        "message": "Login success",
        "username": user["username"],
        "token": token,
    }


# =========================================
# LOGOUT
# =========================================

@app.post("/logout")
def logout(request: Request):

    with database() as cur:

        cur.execute(
            """
            DELETE FROM robin_sessions

            WHERE token_hash = %s
            """,
            (digest(token_from(request)),),
        )

    return {
        "message": "Logged out"
    }


# =========================================
# GET ALL USER CONVERSATIONS
# =========================================

@app.get("/chats")
def chats(request: Request):

    with authenticated(request) as (cur, user):

        cur.execute(
            """
            SELECT id, title

            FROM robin_chats

            WHERE user_id = %s

            ORDER BY updated_at DESC, id DESC
            """,
            (user["id"],),
        )

        return {
            "user": user,
            "chats": cur.fetchall(),
        }


# =========================================
# GET A PARTICULAR CONVERSATION
# =========================================

@app.get("/chats/{chat_id}")
def read_chat(chat_id: int, request: Request):

    with authenticated(request) as (cur, user):

        chat = owned_chat(
            cur,
            user["id"],
            chat_id,
        )

        cur.execute(
            """
            SELECT id, question, reply

            FROM robin_turns

            WHERE chat_id = %s

            ORDER BY id
            """,
            (chat_id,),
        )

        return {
            "chat": chat,
            "turns": cur.fetchall(),
        }


# =========================================
# RENAME CONVERSATION
# =========================================

@app.patch("/chats/{chat_id}")
def rename_chat(
    chat_id: int,
    data: Title,
    request: Request,
):

    title = data.title.strip()

    if not title:

        raise HTTPException(
            422,
            "Give this conversation a name."
        )

    with authenticated(request) as (cur, user):

        owned_chat(
            cur,
            user["id"],
            chat_id,
            lock=True,
        )

        cur.execute(
            """
            UPDATE robin_chats

            SET title = %s

            WHERE id = %s AND user_id = %s
            """,
            (
                title,
                chat_id,
                user["id"],
            ),
        )

    return {
        "id": chat_id,
        "title": title,
    }


# =========================================
# DELETE CONVERSATION
# =========================================

@app.delete("/chats/{chat_id}")
def delete_chat(chat_id: int, request: Request):

    with authenticated(request) as (cur, user):

        cur.execute(
            """
            DELETE FROM robin_chats

            WHERE id = %s AND user_id = %s
            """,
            (
                chat_id,
                user["id"],
            ),
        )

        if not cur.rowcount:

            raise HTTPException(
                404,
                "Conversation unavailable. Refresh your chats."
            )

    return {
        "id": chat_id
    }

# =========================================
# LONG-TERM MEMORY MODEL
# =========================================

class UserMemory(BaseModel):

    preferred_name: str = Field(
        default="",
        max_length=100
    )

    profession: str = Field(
        default="",
        max_length=150
    )

    programming_language: str = Field(
        default="",
        max_length=100
    )

    response_language: str = Field(
        default="",
        max_length=100
    )

    interests: str = Field(
        default="",
        max_length=500
    )

    response_style: str = Field(
        default="",
        max_length=100
    )

    additional_info: str = Field(
        default="",
        max_length=1000
    )

    @field_validator("*")
    @classmethod
    def clean_memory(cls, value):

        return value.strip()


# =========================================
# FETCH USER MEMORY FROM MYSQL
# =========================================

def get_user_memory(cur, user_id):

    cur.execute(
        """
        SELECT
            preferred_name,
            profession,
            programming_language,
            response_language,
            interests,
            response_style,
            additional_info

        FROM robin_memory

        WHERE user_id = %s
        """,
        (user_id,),
    )

    memory = cur.fetchone()

    if not memory:

        return UserMemory().model_dump()

    return {
        key: value or ""
        for key, value in memory.items()
    }


# =========================================
# GET SAVED MEMORY
# =========================================

@app.get("/memory")
def get_memory(request: Request):

    with authenticated(request) as (cur, user):

        memory = get_user_memory(
            cur,
            user["id"],
        )

        return {
            "memory": memory
        }


# =========================================
# SAVE OR UPDATE MEMORY
# =========================================

@app.post("/memory")
def save_memory(
    data: UserMemory,
    request: Request,
):

    with authenticated(request) as (cur, user):

        values = (
            data.preferred_name,
            data.profession,
            data.programming_language,
            data.response_language,
            data.interests,
            data.response_style,
            data.additional_info,
        )

        cur.execute(
            """
            INSERT INTO robin_memory (
                user_id,
                preferred_name,
                profession,
                programming_language,
                response_language,
                interests,
                response_style,
                additional_info
            )

            VALUES (
                %s, %s, %s, %s,
                %s, %s, %s, %s
            )

            ON DUPLICATE KEY UPDATE

                preferred_name = %s,

                profession = %s,

                programming_language = %s,

                response_language = %s,

                interests = %s,

                response_style = %s,

                additional_info = %s
            """,
            (user["id"],) + values + values,
        )

    return {
        "message": "Memory saved successfully",
        "memory": data.model_dump(),
    }


# =========================================
# DELETE ALL SAVED MEMORY
# =========================================

@app.delete("/memory")
def delete_memory(request: Request):

    with authenticated(request) as (cur, user):

        cur.execute(
            """
            DELETE FROM robin_memory

            WHERE user_id = %s
            """,
            (user["id"],),
        )

    return {
        "message": "Memory cleared successfully"
    }
# =========================================
# AI CHAT ENDPOINT
# =========================================

@app.post("/chat")
def send_message(
    message: Message,
    request: Request,
):

    message.text = message.text.strip()

    if not message.text:

        raise HTTPException(
            422,
            "Type a message first."
        )


    # =====================================
    # VERIFY USER AND LOAD MEMORY
    # =====================================

    with authenticated(request) as (cur, user):

        turns = []

        # Load long-term memory

        memory = get_user_memory(
            cur,
            user["id"],
        )


        # Load current conversation history

        if message.chat_id is not None:

            owned_chat(
                cur,
                user["id"],
                message.chat_id,
            )

            turns = recent_turns(
                cur,
                message.chat_id,
            )


        # Prevent conflicting updates

        check_version(
            message.last_turn_id,
            turns[-1]["id"] if turns else None,
        )


    # =====================================
    # GENERATE PERSONALIZED RESPONSE
    # =====================================

    try:

        reply = ai_response(
            message.text,
            turns,
            message.utc_offset,
            memory,
        )

    except Exception:

        raise HTTPException(
            502,
            "Robin couldn't answer. Your message wasn't saved."
        ) from None


    # =====================================
    # SAVE CONVERSATION
    # =====================================

    return save_turn(
        request,
        message,
        reply,
    )