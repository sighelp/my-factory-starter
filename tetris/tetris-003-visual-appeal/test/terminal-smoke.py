#!/usr/bin/env python3
"""Run from the project root: python3 test/terminal-smoke.py (POSIX PTY)."""

import codecs
import fcntl
import os
import pty
import re
import select
import signal
import struct
import subprocess
import termios
import time


ROWS, COLS = 24, 48
ENTER = re.compile(r"\x1b\[\?1049h\x1b\[\?25l")
LEAVE = "\x1b[?25h\x1b[?1049l"
# Every redraw homes the cursor and paints 24 full rows without a final newline.
LINE = rf"\x1b\[2K([^\r\n\x1b]{{{COLS}}})"
# The PTY's ONLCR can insert an extra carriage return before each newline.
FRAME = re.compile(r"(?:\x1b\[2J)?\x1b\[H" + r"\r{1,2}\n".join([LINE] * ROWS))


def smoke_test(master, slave):
    fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", ROWS, COLS, 0, 0))
    original = termios.tcgetattr(slave)
    env = dict(os.environ, TERM="xterm-256color", NO_COLOR="1")
    decoder = codecs.getincrementaldecoder("utf-8")()
    pending = ""

    def receive(pattern, *, search=False):
        nonlocal pending
        deadline = time.monotonic() + 5
        while True:
            match = (pattern.search if search else pattern.match)(pending)
            if match:
                pending = pending[match.end():]
                return match.groups()
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not select.select([master], [], [], remaining)[0]:
                raise AssertionError(f"Timed out waiting for terminal output: {pending[:200]!r}")
            pending += decoder.decode(os.read(master, 65536))

    def frame_until(predicate):
        for _ in range(30):
            frame = receive(FRAME)
            assert frame[0].startswith("▦  T E T R I S")
            assert frame[1].startswith("┌") and frame[-2].startswith("└")
            assert any("CONTROLS" in row for row in frame)
            if predicate(frame):
                return frame
        raise AssertionError("Expected game state did not appear")

    def score(frame):
        return int(re.search(r"Score\s+(\d+)", frame[3])[1])

    def left_edge(frame):
        return min(match.start() for row in frame[2:22]
                   for match in re.finditer(r"[IJLOSTZ] ", row[:21]))

    with subprocess.Popen(["npm", "start"], stdin=slave, stdout=slave, stderr=slave,
                          env=env, start_new_session=True) as game:
        try:
            receive(ENTER, search=True)  # Skip npm's startup banner.
            opening = frame_until(lambda frame: frame[-1].startswith("PLAYING"))
            assert score(opening) == 0
            assert not termios.tcgetattr(slave)[3] & (termios.ICANON | termios.ECHO)

            os.write(master, b"\x1b[D")
            frame_until(lambda frame: left_edge(frame) == left_edge(opening) - 2)

            os.write(master, b"p")
            frame_until(lambda frame: frame[-1].startswith("PAUSED"))
            os.write(master, b"p")
            frame_until(lambda frame: frame[-1].startswith("PLAYING"))

            os.write(master, b" ")
            frame_until(lambda frame: score(frame) > 0)
            os.write(master, b" " * 24)
            over = frame_until(lambda frame: frame[-1].startswith("GAME OVER"))
            assert "R Play again" in over[-1] and "Q Quit" in over[-1]

            os.write(master, b"r")
            restarted = frame_until(lambda frame: frame[-1].startswith("PLAYING"))
            assert score(restarted) == 0
            os.write(master, b"p")
            frame_until(lambda frame: frame[-1].startswith("PAUSED"))

            os.write(master, b"q")
            receive(re.compile(re.escape(LEAVE)))
            exit_code = game.wait(timeout=5)
            assert exit_code == 0, exit_code
            assert termios.tcgetattr(slave) == original
        finally:
            if game.poll() is None:
                try:
                    os.killpg(game.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass


if __name__ == "__main__":
    master_fd, slave_fd = pty.openpty()
    try:
        smoke_test(master_fd, slave_fd)
    finally:
        os.close(master_fd)
        os.close(slave_fd)
    print("24-row terminal smoke test passed: gameplay, game over, restart, and terminal restoration.")
