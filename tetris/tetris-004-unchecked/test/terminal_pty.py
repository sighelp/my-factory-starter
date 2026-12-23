"""Run from the project root: python3 test/terminal_pty.py (POSIX)."""

import fcntl
import os
import pty
import re
import select
import struct
import subprocess
import termios
import time


HOME = b"\x1b[H"
ENTER = b"\x1b[?1049h\x1b[?25l\x1b[2J"
EXIT = b"\x1b[?1049l\x1b[?25h"
CONTROLS = b"Left/Right: move | Up: rotate | Down: drop | Space: hard drop | Q: quit"
BORDER = b"+" + b"-" * 20 + b"+"


def read_until(master, output, marker, start=0):
    deadline = time.monotonic() + 10
    while output.find(marker, start) == -1:
        remaining = deadline - time.monotonic()
        if remaining <= 0 or not select.select([master], [], [], remaining)[0]:
            raise AssertionError(f"Timed out waiting for {marker!r}: {output[-600:]!r}")
        output.extend(os.read(master, 4096))


def check_frame(frame):
    # A PTY with ONLCR adds a carriage return before each newline.
    rows = re.split(rb"\r+\n", frame)
    assert len(rows) == 24, rows
    assert rows[0] == rows[21] == BORDER
    assert all(re.fullmatch(rb"\|[ IJLOSTZ]{20}\|", row) for row in rows[1:21])
    assert re.fullmatch(rb"(Game over! )?Score: \d+ \| Lines: \d+ \| Level: \d+\x1b\[K", rows[22])
    assert rows[23] == CONTROLS
    assert all(len(row.replace(b"\x1b[K", b"")) < 80 for row in rows)


def main():
    master, slave = pty.openpty()
    try:
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))
        original_mode = termios.tcgetattr(slave)
        with subprocess.Popen(["npm", "start"], stdin=slave, stdout=slave, stderr=slave,
                              env={**os.environ, "TERM": "xterm"}) as game:
            try:
                output = bytearray()
                read_until(master, output, CONTROLS)
                assert ENTER + HOME in output
                assert not termios.tcgetattr(slave)[3] & (termios.ICANON | termios.ECHO)
                initial = output.split(HOME, 1)[1]
                check_frame(initial[:initial.index(CONTROLS) + len(CONTROLS)])
                assert b"Game over!" not in initial

                # Dropping every piece in the center builds a stack without clearing lines.
                os.write(master, b" " * 30)
                read_until(master, output, b"Game over!")
                read_until(master, output, CONTROLS, start=output.index(b"Game over!"))
                os.write(master, b"q")
                read_until(master, output, EXIT)
                assert game.wait(timeout=5) == 0
                assert termios.tcgetattr(slave) == original_mode
                frames = output.split(ENTER, 1)[1].split(EXIT, 1)[0].split(HOME)[1:]
                for frame in frames:
                    check_frame(frame)
                assert b"Game over!" in frames[-1]
            finally:
                if game.poll() is None:
                    game.kill()
    finally:
        os.close(master)
        os.close(slave)
    print("24-row npm start, game over, and terminal restoration passed")


if __name__ == "__main__":
    main()
