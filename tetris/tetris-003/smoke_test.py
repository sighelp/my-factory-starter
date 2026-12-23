"""Exercise npm start in an 80x24 Unix PTY: python3 smoke_test.py."""

import fcntl
import os
from pathlib import Path
import pty
import re
import select
import signal
import struct
import subprocess
import termios
import time


ROWS, COLUMNS = 24, 80
ENTER = b"\x1b[?1049h\x1b[?25l"
DRAW = b"\x1b[H\x1b[J"
LEAVE = b"\x1b[?1049l\x1b[?25h"
CONTROLS = b"Left/Right Move | Up Turn | Down Soft drop | Space Hard drop | Q Quit"


def frames(output):
    """Return complete frames, ignoring any partial final write."""
    return re.findall(re.escape(DRAW) + b"(.*?)" + re.escape(CONTROLS), output, re.S)


def inspect(frame):
    # Unix ONLCR can add a second carriage return before each line feed.
    rows = re.split(rb"\r+\n", frame + CONTROLS)
    assert len(rows) == ROWS, f"expected {ROWS} display rows, got {len(rows)}"
    assert all(len(row) <= COLUMNS for row in rows), "display wraps"
    border = b"+" + b"-" * 20 + b"+"
    assert rows[0] == rows[21] == border, "missing board borders"
    assert rows[23] == CONTROLS, "missing controls"
    score = re.fullmatch(rb"Score: (\d+)  Lines: (\d+)(  \|  Game over!)?", rows[22])
    assert score, f"invalid score row: {rows[22]!r}"
    cells = set()
    for y, row in enumerate(rows[1:21]):
        assert re.fullmatch(rb"\|(?:  |\[\]){10}\|", row), f"invalid board row: {row!r}"
        cells.update((x, y) for x in range(10) if row[1 + 2*x:3 + 2*x] == b"[]")
    return cells, int(score[1]), int(score[2]), bool(score[3])


def origin(cells):
    return min(x for x, _ in cells), min(y for _, y in cells)


def shape(cells):
    left, top = origin(cells)
    return {(x - left, y - top) for x, y in cells}


def main():
    master, slave = pty.openpty()
    process = None
    try:
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", ROWS, COLUMNS, 0, 0))
        original_mode = termios.tcgetattr(slave)
        process = subprocess.Popen(
            ["npm", "start"], cwd=Path(__file__).resolve().parent,
            stdin=slave, stdout=slave, stderr=slave, start_new_session=True,
        )
        output = bytearray()
        consumed = 0

        def read_output(timeout):
            if select.select([master], [], [], timeout)[0]:
                output.extend(os.read(master, 65536))
                return True
            return False

        def wait_for(description, predicate):
            nonlocal consumed
            deadline = time.monotonic() + 5
            while True:
                complete = frames(output)
                while consumed < len(complete):
                    frame = inspect(complete[consumed])
                    consumed += 1
                    if predicate(*frame):
                        return frame
                remaining = deadline - time.monotonic()
                assert remaining > 0 and process.poll() is None, (
                    f"waiting for {description}; recent output: {bytes(output[-1000:])!r}"
                )
                read_output(min(0.1, remaining))

        cells, _, _, _ = wait_for("initial display", lambda c, s, l, g: len(c) == 4 and s == l == 0 and not g)
        assert not termios.tcgetattr(slave)[3] & termios.ICANON, "TTY is not in raw mode"
        left, top = origin(cells)
        initial_shape = shape(cells)
        wait_for("gravity", lambda c, s, l, g: s == 0 and origin(c) == (left, top + 1) and shape(c) == initial_shape)

        # O pieces don't rotate. If one spawned first, lock it and ignore its cells
        # on the board while checking the next piece (the bag has only one O).
        locked = set()
        points = 0
        if initial_shape == {(0, 0), (0, 1), (1, 0), (1, 1)}:
            os.write(master, b" ")
            cells, points, _, _ = wait_for("hard drop of O", lambda c, s, l, g: len(c) == 8 and s > 0)
            locked = {(x, y) for x, y in cells if y >= 18}
            assert len(locked) == 4, "hard drop did not lock O at the bottom"
            initial_shape = shape(cells - locked)
            left, _ = origin(cells - locked)

        def moved_to(column):
            return lambda c, s, l, g: s == points and origin(c - locked)[0] == column and shape(c - locked) == initial_shape

        os.write(master, b"\x1b[D")
        wait_for("left arrow", moved_to(left - 1))
        os.write(master, b"\x1b[C")
        wait_for("right arrow", moved_to(left))
        rotated = shape({(-y, x) for x, y in initial_shape})
        os.write(master, b"\x1b[A")
        cells, _, _, _ = wait_for("up arrow rotation", lambda c, s, l, g: s == points and shape(c - locked) == rotated)
        _, top = origin(cells - locked)
        os.write(master, b"\x1b[B")
        cells, points, _, _ = wait_for(
            "down arrow and one soft-drop point",
            lambda c, s, l, g: s == points + 1 and origin(c - locked)[1] > top and shape(c - locked) == rotated,
        )

        os.write(master, b" ")
        cells, _, _, _ = wait_for(
            "space and hard-drop points",
            lambda c, s, l, g: len(c) == len(locked) + 8 and s > points and (s - points) % 2 == 0,
        )
        # Stack in the middle without clearing any lines until the spawn is blocked.
        for _ in range(24):
            os.write(master, b" ")
            cells, _, _, over = wait_for("next hard drop", lambda c, s, l, g: len(c) == len(cells) + 4 or g)
            if over:
                break
        else:
            raise AssertionError("stacking pieces did not reach game over")

        os.write(master, b"q")
        assert process.wait(timeout=5) == 0, "Q did not exit cleanly"
        while read_output(0):
            pass
        assert termios.tcgetattr(slave) == original_mode, "TTY settings were not restored"
        _, entered, display = bytes(output).partition(ENTER)
        assert entered and display.endswith(LEAVE), "alternate screen or cursor not restored"
        # Check the entire display stream so extra writes (including a trailing
        # newline that would scroll a 24-row display) cannot pass unnoticed.
        complete = frames(display)
        for frame in complete[consumed:]:
            inspect(frame)
        expected = b"".join(DRAW + frame + CONTROLS for frame in complete) + LEAVE
        assert display == expected, "unexpected output between display frames"
        print("80x24 PTY smoke test passed: gravity, arrows, scoring, game over, and clean quit")
    finally:
        if process is not None and process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
        os.close(master)
        os.close(slave)


if __name__ == "__main__":
    main()
