import fcntl
import os
import pty
import re
import select
import subprocess
import termios
import time
from contextlib import contextmanager


HOME = b'\x1b[H'
ENTER = b'\x1b[?1049h'
LEAVE = b'\x1b[?1049l'
FRAME = re.compile(re.escape(HOME) + rb'(.*?)\x1b\[K', re.S)


class Terminal:
    def __init__(self, master):
        self.master = master
        self.output = bytearray()

    def poll(self, timeout):
        if select.select([self.master], [], [], timeout)[0]:
            self.output.extend(os.read(self.master, 65536))

    def frames(self):
        return [re.split(rb'\r+\n', frame) for frame in FRAME.findall(self.output)]

    def next_frame(self, count):
        deadline = time.monotonic() + 3
        while len(self.frames()) <= count and time.monotonic() < deadline:
            self.poll(0.1)
        assert len(self.frames()) > count, bytes(self.output)
        return self.frames()[-1]

    def press(self, keys):
        count = len(self.frames())
        os.write(self.master, keys)
        return self.next_frame(count)


@contextmanager
def game():
    master, slave = pty.openpty()
    termios.tcsetwinsize(slave, (24, 80))
    before = termios.tcgetattr(slave)

    def controlling_terminal():
        os.setsid()
        fcntl.ioctl(0, termios.TIOCSCTTY, 0)

    try:
        with subprocess.Popen(['npm', 'start'], stdin=slave, stdout=slave,
                              stderr=slave, preexec_fn=controlling_terminal,
                              env={**os.environ, 'TERM': 'xterm-256color'}) as process:
            try:
                terminal = Terminal(master)
                terminal.next_frame(0)
                assert os.get_terminal_size(master).lines == 24
                assert terminal.output.count(ENTER) == 1
                raw = termios.tcgetattr(slave)[3]
                assert not raw & (termios.ICANON | termios.ECHO | termios.ISIG)
                yield terminal, process, slave, before
            finally:
                if process.poll() is None:
                    os.write(master, b'q')
                    try:
                        process.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        process.kill()
    finally:
        os.close(master)
        os.close(slave)


def cells(frame):
    return {(x, y) for y, row in enumerate(frame[2:22])
            for x, value in enumerate(row[1:-1]) if value == ord('#')}


def quit_and_check(terminal, process, slave, before, key, code):
    os.write(terminal.master, key)
    assert process.wait(timeout=3) == code
    while select.select([terminal.master], [], [], 0)[0]:
        terminal.poll(0)
    assert terminal.output.count(LEAVE) == 1
    assert terminal.output.endswith(LEAVE), bytes(terminal.output[-150:])
    assert termios.tcgetattr(slave) == before
    for frame in terminal.frames():
        assert len(frame) == 24 and all(len(row) <= 80 for row in frame)
        assert frame[1] == frame[22] == b'+----------+'
        assert all(re.fullmatch(rb'\|[ #]{10}\|', row) for row in frame[2:22])


with game() as (terminal, process, slave, before):
    initial = terminal.frames()[0]
    assert initial[0] == b'Tetris  Score: 0'
    assert b'Space: Hard drop' in initial[-1]
    active = cells(initial)
    assert len(active) == 4 and min(y for x, y in active) == 0
    moved = cells(terminal.press(b'\x1b[D'))
    assert moved == {(x - 1, y) for x, y in active}
    assert cells(terminal.press(b'\x1b[C')) == active
    rotated = cells(terminal.press(b'\x1b[A'))
    left = min(x for x, y in active)
    bottom = max(y for x, y in active)
    assert rotated == {(left + bottom - y, x - left) for x, y in active}
    dropped = cells(terminal.press(b'\x1b[B'))
    assert dropped == {(x, y + 1) for x, y in rotated}
    gravity = cells(terminal.next_frame(len(terminal.frames())))
    assert gravity == {(x, y + 1) for x, y in dropped}

    frame = terminal.press(b' ')
    assert len(cells(frame)) == 8 and max(y for x, y in cells(frame)) == 19
    for _ in range(25):
        if b'Game over!' in frame[-1]:
            break
        frame = terminal.press(b' ')
    assert frame[0].startswith(b'Tetris  Final score: ')
    assert frame[-1] == b'Game over!  Q: Quit'
    count = len(terminal.frames())
    os.write(terminal.master, b'\x1b[B ')
    terminal.poll(0.7)
    assert len(terminal.frames()) == count
    quit_and_check(terminal, process, slave, before, b'q', 0)

with game() as (terminal, process, slave, before):
    quit_and_check(terminal, process, slave, before, b'\x03', 130)

print('PASS: 24-row gameplay and game-over frames; Q and Ctrl+C restore the terminal')
