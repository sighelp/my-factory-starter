"""Run npm start on a real, 24-row pseudo-terminal (POSIX, no dependencies)."""

import os
import pty
import re
import select
import signal
import subprocess
import termios
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HOME = b"\x1b[H"
CLEAR = b"\x1b[2K"
ENTER = b"\x1b[?1049h\x1b[?25l"
LEAVE = b"\x1b[?25h\x1b[?1049l"
CONTROLS = b"Left/Right: move  Up: turn  Down: soft drop  Space: drop  Q: quit"
BORDER = b"+--------------------+"


def smoke(quit_key, exit_code, play_to_end=False):
    master, slave = pty.openpty()
    termios.tcsetwinsize(slave, (24, 80))
    original = termios.tcgetattr(slave)
    process = None
    transcript = bytearray()

    def read(timeout):
        if select.select([master], [], [], max(0, timeout))[0]:
            transcript.extend(os.read(master, 65536))
            return True
        return False

    def wait_for(marker, start=0):
        deadline = time.monotonic() + 5
        while transcript.find(marker, start) == -1:
            assert read(deadline - time.monotonic()) and time.monotonic() < deadline, (
                f"Timed out waiting for {marker!r}; tail: {transcript[-800:]!r}"
            )

    try:
        process = subprocess.Popen(
            ["npm", "start"], cwd=ROOT, stdin=slave, stdout=slave, stderr=slave,
            env={**os.environ, "npm_config_progress": "false"},
            start_new_session=True,
        )
        wait_for(CONTROLS)
        assert ENTER in transcript
        assert not termios.tcgetattr(slave)[3] & termios.ICANON

        if play_to_end:
            first_frame = bytes(transcript).split(HOME, 1)[1].split(CONTROLS, 1)[0]
            wait_for(CONTROLS, len(transcript))  # Gravity, without any input.
            second_frame = bytes(transcript).split(HOME, 2)[2].split(CONTROLS, 1)[0]
            assert first_frame != second_frame
            start = len(transcript)
            os.write(master, b"\x1b[B")  # Down arrow: soft drop scores a point.
            wait_for(b"Score: 1  Lines: 0", start)
            os.write(master, b" " * 24)  # Stack hard drops until the spawn is blocked.
            wait_for(b"GAME OVER")
            wait_for(CONTROLS, transcript.index(b"GAME OVER"))
            assert not read(0.7), "Gravity should stop after game over"

        os.write(master, quit_key)
        assert process.wait(timeout=5) == exit_code
        while read(0):
            pass
        assert transcript.endswith(LEAVE), f"Unexpected exit output: {transcript[-150:]!r}"
        assert termios.tcgetattr(slave) == original, "Terminal settings not restored"

        # HOME starts every frame. The last row must not end with a newline,
        # which would scroll the display in a 24-row terminal.
        frames = bytes(transcript).split(ENTER, 1)[1][:-len(LEAVE)].split(HOME)
        assert frames.pop(0) == b""
        for frame in frames:
            # The PTY may translate the LF to CRLF via ONLCR.
            rows = re.split(rb"\r{1,2}\n", frame)
            assert len(rows) == 24, f"Expected 24 rows, got {len(rows)}"
            assert all(row.startswith(CLEAR) for row in rows)
            rows = [row[len(CLEAR):] for row in rows]
            assert re.fullmatch(rb"(?:GAME OVER  )?Score: \d+  Lines: \d+", rows[0])
            assert rows[1] == rows[22] == BORDER
            assert all(re.fullmatch(rb"\|[ IJLOSTZ]{20}\|", row) for row in rows[2:22])
            assert rows[23] == CONTROLS
        assert rows[0].startswith(b"GAME OVER") == play_to_end
    finally:
        if process is not None and process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
        os.close(master)
        os.close(slave)


if __name__ == "__main__":
    smoke(b"q", 0, play_to_end=True)
    smoke(b"\x03", 130)
    print("Terminal smoke passed: 24 rows, gravity, drops, game over, Q and Ctrl+C.")
