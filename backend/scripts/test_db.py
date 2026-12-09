"""
Step 5 test: an unknown number becomes a known one.

Usage (with .env.local filled):
  uv run python scripts/test_db.py +919999999999

What it does:
  1. front_desk_lookup(phone)          -> expect known=false
  2. front_desk_save(..., 'yes', ...)  -> expect saved=true
  3. front_desk_lookup(phone)          -> expect known=true, open_case present
  4. front_desk_save with consent 'no' on a FRESH number -> expect saved=false (consent gate)
  5. front_desk_close(..., 'yes')      -> expect saved=true, case becomes handed_off

Uses a clearly fake test name/problem so you can delete the row afterwards:
  delete from callers where phone = '<the test phone>';  -- cascades to cases
"""
import asyncio
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).parent.parent / ".env.local")


async def main(phone: str) -> None:
    import psycopg

    url = os.environ["DATABASE_URL"]
    async with await psycopg.AsyncConnection.connect(url) as conn:
        async with conn.cursor() as cur:
            async def call(sql, params):
                await cur.execute(sql, params)
                row = await cur.fetchone()
                print(json.dumps(row[0], indent=2, default=str) if row else "no row")
                await conn.commit()

            print("1) lookup (unknown expected):")
            await call("select front_desk_lookup(%s)", (phone,))

            print("2) save with consent=yes:")
            await call(
                "select front_desk_save(%s,%s,%s,%s,%s,%s,%s,%s)",
                (phone, "yes", "Test Caller", "DB test row — safe to delete",
                 "Testing the front desk tracker", "Nothing yet", "low", None),
            )

            print("3) lookup again (known expected):")
            await call("select front_desk_lookup(%s)", (phone,))

            fresh = phone + "9" if len(phone) < 15 else "+10000000000"
            print(f"4) consent gate — save with consent=no on fresh number {fresh} (saved=false expected):")
            await call(
                "select front_desk_save(%s,%s,%s,%s,%s,%s,%s,%s)",
                (fresh, "no", "Should Not Save", None, "x", None, None, None),
            )

            print("5) close with handed_off=yes:")
            await call(
                "select front_desk_close(%s,%s,%s,%s)",
                (phone, "Test caller rang to verify the tracker. Handed off in the test script.", "test complete", "yes"),
            )

    print("\nDone. Clean up with:  delete from callers where phone = '<test phone>';")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: uv run python scripts/test_db.py +<test phone in international format>")
        raise SystemExit(2)
    asyncio.run(main(sys.argv[1]))
