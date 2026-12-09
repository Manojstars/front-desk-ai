"""
AI Front Desk — agent.py
Steps 4 + 5 + 6 of The AI Front Desk guide (Angus Sewell), combined into one file.

- Step 4: AgentServer + @server.rtc_session(agent_name="front-desk")
          STT via LiveKit Inference (deepgram/nova-3), LLM via LiveKit Inference,
          TTS via the Fish Audio PLUGIN directly (not LiveKit Inference) —
          cloned voices only work through the plugin with your own FISH_API_KEY.
- Step 5: Memory via the 3 Postgres functions from Step 1 only.
          The agent never touches the tables directly.
- Step 6: Warm transfer via WarmTransferTask (beta.workflows), sip_call_to param.
          close_out_call(handed_off="yes") runs BEFORE the transfer.

Run locally:  uv run python agent.py dev   (or: lk agent dev)
Deploy:       lk agent create
"""
from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).with_name(".env.local"))

from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    JobContext,
    RunContext,
    cli,
    function_tool,
    inference,
)
from livekit.plugins import fishaudio

logger = logging.getLogger("front-desk")

# ---------------------------------------------------------------------------
# Config (all from .env.local — never inline a key, never print one)
# ---------------------------------------------------------------------------
FISH_VOICE_ID = os.environ.get("FISH_VOICE_ID", "")
DATABASE_URL = os.environ.get("DATABASE_URL", "")
OWNER_PHONE = os.environ.get("OWNER_PHONE", "")
OUTBOUND_TRUNK = os.environ.get("LIVEKIT_SIP_OUTBOUND_TRUNK", "")
BUSINESS_NAME = os.environ.get("BUSINESS_NAME", "your business")

_PROMPT_PATH = Path(__file__).parent / "prompts" / "system_prompt.txt"
SYSTEM_PROMPT = (
    _PROMPT_PATH.read_text(encoding="utf-8").replace("[YOUR BUSINESS]", BUSINESS_NAME)
    if _PROMPT_PATH.exists()
    else f"You are the front desk for {BUSINESS_NAME}. You collect context and hand off to a human. You never solve problems."
)

# ---------------------------------------------------------------------------
# Database pool — one pool for the whole agent process, not one per call
# ---------------------------------------------------------------------------
_pool = None


def _get_pool():
    global _pool
    if _pool is None:
        if not DATABASE_URL:
            raise RuntimeError("DATABASE_URL is not set in .env.local")
        from psycopg_pool import AsyncConnectionPool

        _pool = AsyncConnectionPool(conninfo=DATABASE_URL, open=False, min_size=1, max_size=5)
    return _pool


async def _call_fn(sql: str, params: tuple) -> str:
    """Run one of the three front_desk_* functions and return its JSON as text."""
    pool = _get_pool()
    if not pool.closed and pool._opened is False:  # first use
        try:
            await pool.open(wait=True)
        except Exception:
            pass
    async with pool.connection() as conn:
        async with conn.cursor() as cur:
            await cur.execute(sql, params)
            row = await cur.fetchone()
            if row is None:
                return json.dumps({"saved": False, "reason": "no result"})
            value = row[0]
            return value if isinstance(value, str) else json.dumps(value)


# ---------------------------------------------------------------------------
# Session userdata — the caller's phone lives HERE so every tool can read it
# ---------------------------------------------------------------------------
@dataclass
class UserData:
    phone: str = ""
    lookup_done: bool = field(default=False)


# ---------------------------------------------------------------------------
# Agent
# ---------------------------------------------------------------------------
class FrontDeskAgent(Agent):
    def __init__(self) -> None:
        super().__init__(instructions=SYSTEM_PROMPT)

    # --- Step 5 tools -------------------------------------------------------

    @function_tool()
    async def look_up_caller(self, ctx: RunContext[UserData]) -> str:
        """Look up the caller by their phone number. Call this FIRST on every call, before saying anything else. Needs no input."""
        phone = ctx.userdata.phone
        try:
            result = await _call_fn("select front_desk_lookup(%s)", (phone,))
            ctx.userdata.lookup_done = True
            return result
        except Exception as e:  # never let a DB error end a phone call
            logger.warning("lookup failed for %s: %s", phone, e)
            return json.dumps({"known": False, "consent": False, "error": "lookup unavailable — keep talking and transfer anyway"})

    @function_tool()
    async def save_caller_notes(
        self,
        ctx: RunContext[UserData],
        consent: str,
        name: str | None = None,
        notes: str | None = None,
        problem: str | None = None,
        what_tried: str | None = None,
        urgency: str | None = None,
        needed_by: str | None = None,
    ) -> str:
        """Save the caller's details and their case. Pass consent as the string "yes" only if they actually agreed. Never use quotation marks in saved text."""
        phone = ctx.userdata.phone
        try:
            return await _call_fn(
                "select front_desk_save(%s,%s,%s,%s,%s,%s,%s,%s)",
                (phone, consent, name, notes, problem, what_tried, urgency, needed_by),
            )
        except Exception as e:
            logger.warning("save failed for %s: %s", phone, e)
            return json.dumps({"saved": False, "reason": "database error — keep talking and transfer anyway"})

    @function_tool()
    async def close_out_call(
        self,
        ctx: RunContext[UserData],
        summary: str,
        outcome: str,
        handed_off: str,
    ) -> str:
        """Close out the call in the tracker. Call with handed_off "yes" BEFORE transferring, or "no" before hanging up without a transfer. Summary: two sentences, third person."""
        phone = ctx.userdata.phone
        try:
            return await _call_fn(
                "select front_desk_close(%s,%s,%s,%s)",
                (phone, summary, outcome, handed_off),
            )
        except Exception as e:
            logger.warning("close failed for %s: %s", phone, e)
            return json.dumps({"saved": False, "reason": "database error"})

    # --- Step 6 tool --------------------------------------------------------

    @function_tool()
    async def transfer_to_owner(self, ctx: RunContext[UserData]) -> str:
        """Warm-transfer the caller to the owner. The owner is briefed from the conversation first; the caller hears hold music and none of the briefing. Only call AFTER close_out_call with handed_off "yes"."""
        if not OWNER_PHONE:
            return "Transfer is not configured yet (OWNER_PHONE missing). Apologise, say someone will call them back, and end politely."
        if not OUTBOUND_TRUNK:
            return "Transfer is not configured yet (outbound SIP trunk missing). Apologise, say someone will call them back, and end politely."
        try:
            from livekit.agents.beta.workflows import WarmTransferTask

            result = await WarmTransferTask(
                sip_call_to=OWNER_PHONE,
                sip_trunk_id=OUTBOUND_TRUNK,
                chat_ctx=self.chat_ctx,
            )
            return f"Transfer completed. Human joined: {getattr(result, 'human_agent_identity', 'owner')}"
        except Exception as e:
            logger.warning("warm transfer failed: %s", e)
            return "The transfer did not go through. Apologise, say someone will call them back shortly, and end politely."


# ---------------------------------------------------------------------------
# Entrypoint (Step 4) — AgentServer API, NOT the old WorkerOptions API
# ---------------------------------------------------------------------------
server = AgentServer()


@server.rtc_session(agent_name="front-desk")
async def entrypoint(ctx: JobContext) -> None:
    # Wait for the SIP participant to actually join BEFORE reading the number,
    # or every caller looks like a new caller.
    phone = ""
    try:
        participant = await ctx.wait_for_participant()
        phone = participant.attributes.get("sip.phoneNumber", "") or ""
    except Exception as e:
        logger.warning("wait_for_participant failed (%s) — falling back to room participants", e)
        for p in ctx.room.remote_participants.values():
            if p.attributes.get("sip.phoneNumber"):
                phone = p.attributes["sip.phoneNumber"]
                break

    userdata = UserData(phone=phone)

    session = AgentSession[UserData](
        userdata=userdata,
        stt=inference.STT(model="deepgram/nova-3", language="en"),
        llm=inference.LLM(model="google/gemma-4-31b-it"),
        # Fish via the PLUGIN with your own key — cloned voices do NOT work
        # through LiveKit Inference. Param is voice_id (Fish's API calls it reference_id).
        # Guide Step 4: model="s2.1-pro". If your Fish account is on the free
        # API tier, try model="s2.1-pro-free" instead — same voice, free string.
        tts=fishaudio.TTS(model="s2.1-pro", voice_id=FISH_VOICE_ID) if FISH_VOICE_ID else inference.TTS(model="fishaudio/s2.1-pro"),
        # record=False is set at start below — nothing stored before consent.
    )

    await session.start(
        agent=FrontDeskAgent(),
        room=ctx.room,
        record=False,
    )


if __name__ == "__main__":
    cli.run_app(server)
