import os
import re

from datetime import datetime, timezone

from urllib.parse import quote, urlsplit

import requests

from fastapi import HTTPException


# =========================================
# CLEAN SEARCH RESULT TEXT
# =========================================

def plain(value):

    text = " ".join(
        str(value or "").split()
    )

    return re.sub(
        r"([\\\[\]*_<>~#\x60|])",
        r"\\\1",
        text,
    )


# =========================================
# REAL-TIME WEB SEARCH
# =========================================

def search_web(query):

    api_key = os.getenv(
        "TAVILY_API_KEY",
        ""
    ).strip()


    # =====================================
    # VALIDATE CONFIGURATION
    # =====================================

    if not api_key:

        raise HTTPException(
            503,
            "Web search is not configured on the server."
        )


    if not 1 <= len(query) <= 400:

        raise HTTPException(
            422,
            "Use a search query of 1 to 400 characters."
        )


    # =====================================
    # CALL TAVILY API
    # =====================================

    try:

        response = requests.post(

            "https://api.tavily.com/search",

            headers={

                "Authorization": f"Bearer {api_key}",

            },

            json={

                "query": query,

                "search_depth": "basic",

                "max_results": 5,

                "max_age_hours": 0,

                "include_answer": "basic",

                "include_raw_content": False,

            },

            timeout=(5, 25),

            allow_redirects=False,

        )


        # =================================
        # HANDLE INVALID API KEY
        # =================================

        if response.status_code in (401, 403):

            raise HTTPException(
                503,
                "Check the Tavily key on the backend."
            )


        # =================================
        # HANDLE SEARCH LIMITS
        # =================================

        if response.status_code in (
            429,
            432,
            433,
        ):

            raise HTTPException(
                429,
                "Search limit reached. Check Tavily usage."
            )


        # =================================
        # HANDLE SERVICE CAPACITY
        # =================================

        if response.status_code == 434:

            raise HTTPException(
                503,
                "Live search is busy. Try again shortly."
            )


        if response.status_code != 200:

            raise HTTPException(
                502,
                "Web search failed. Try a shorter query."
            )


        data = response.json()


    except requests.Timeout:

        raise HTTPException(
            504,
            "Search timed out. Please retry."
        ) from None


    except (
        requests.RequestException,
        ValueError,
    ):

        raise HTTPException(
            502,
            "Could not reach the search service."
        ) from None


    # =====================================
    # VALIDATE SEARCH RESULTS
    # =====================================

    if not isinstance(data, dict) or not isinstance(
        data.get("results"),
        list,
    ):

        raise HTTPException(
            502,
            "Unexpected search response."
        )


    # =====================================
    # EXTRACT SOURCE LINKS
    # =====================================

    links = []

    seen = set()


    for item in data["results"][:5]:

        if not isinstance(item, dict):

            continue


        url = str(
            item.get("url") or ""
        ).strip()


        try:

            parts = urlsplit(url)

            host = parts.hostname

        except ValueError:

            continue


        # Only allow valid HTTP and HTTPS links

        if (
            parts.scheme not in ("https", "http")
            or not host
            or parts.username is not None
            or "\\" in url
            or url in seen
        ):

            continue


        seen.add(url)


        title = plain(
            str(
                item.get("title") or host
            )[:110]
        )


        safe_url = quote(
            url,
            safe=":/?&=%#+,;@!$-._~"
        )


        links.append(
            f"- [{title}]({safe_url}) — {plain(host)}"
        )


    # =====================================
    # HANDLE EMPTY RESULTS
    # =====================================

    if not links:

        raise HTTPException(
            404,
            "No web sources found. Try a different query."
        )


    # =====================================
    # EXTRACT SEARCH SUMMARY
    # =====================================

    answer = plain(
        data.get("answer")
    ) or "I found these pages, but no summary."


    # =====================================
    # SEARCH TIMESTAMP
    # =====================================

    stamp = datetime.now(
        timezone.utc
    ).strftime(
        "%d %b %Y, %H:%M UTC"
    )


    # =====================================
    # FORMAT RESPONSE USING MARKDOWN
    # =====================================

    return (
        f"{answer}\n\n"
        "### Web sources\n\n"
        + "\n".join(links)
        + f"\n\n*Searched {stamp}*"
    )