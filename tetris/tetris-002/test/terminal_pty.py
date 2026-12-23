"""Exercise npm start with real terminal dimensions and termios state."""

import fcntl
import os
import pty
import re
import select
import signal
import struct
import subprocess
import sys
import termios
import time


ENTER = b'\x1b[?1049h\x1b[?25l'
EXIT = b'\x1b[?25h\x1b[?1049l'
HOME = b'\x1b[H'
CLEAR_LINE = b'\x1b[K'


def check_session(columns, exit_key, command):
    master, slave = pty.openpty()
    child = None
    output = bytearray()

    def read_next(timeout):
        if select.select([master], [], [], timeout)[0]:
            output.extend(os.read(master, 65536))

    def wait_for(ready):
        deadline = time.monotonic() + 4
        while not ready():
            remaining = deadline - time.monotonic()
            assert remaining > 0, bytes(output[-2048:])
            read_next(min(remaining, 0.1))

    try:
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack('HHHH', 24, columns, 0, 0))
        original = termios.tcgetattr(slave)
        child = subprocess.Popen(command, stdin=slave, stdout=slave, stderr=slave,
                                 start_new_session=True)

        if columns >= 55:
            controls = b'Left/Right/Down: move  Up: rotate  Space: drop  Q: quit'
        elif columns >= 21:
            controls = b'Left/Right/Down: move'
        else:
            controls = b'Arrows: move'
        footer = CLEAR_LINE + controls
        gravity = exit_key == 'ctrl-c'
        wait_for(lambda: output.count(footer) >= (2 if gravity else 1))
        assert ENTER in output
        mode = termios.tcgetattr(slave)[3]
        assert not mode & (termios.ICANON | termios.ECHO), 'game did not enter raw mode'

        if not gravity:
            # Centered drops build a stack until the next piece cannot spawn.
            os.write(master, b' ' * 24)
            wait_for(lambda: CLEAR_LINE + b'Game over!' in output)
        os.write(master, b'\x03' if gravity else b'q')
        wait_for(lambda: EXIT in output)
        assert child.wait(timeout=2) == 0
        assert termios.tcgetattr(slave) == original, 'terminal attributes were not restored'

        session = output.split(ENTER, 1)[1].split(EXIT, 1)[0]
        frames = session.split(HOME)
        assert frames.pop(0) == b'', 'expected cursor home before first frame'
        assert len(frames) >= 2
        for frame in frames:
            # PTYs may translate LF to CRLF, adding a second CR. One CR is
            # required before moving down to cancel wrap at the right margin.
            lines = re.split(rb'\r+\n', frame)
            assert len(lines) == 24, lines
            for line in lines:
                assert line.startswith(CLEAR_LINE), line
                text = line[len(CLEAR_LINE):]
                assert re.fullmatch(rb'[ -~]+', text), text
                assert len(text) <= columns, (columns, text)
            assert b'Score:' in lines[0] or b'S:' in lines[0], lines[0]
            assert all(row.startswith(CLEAR_LINE + b'|') and row.endswith(b'|')
                       for row in lines[2:22]), lines[2:22]

        assert b'Up: rotate' in frames[0]
        assert re.search(rb'Space: ?drop', frames[0])
        assert re.search(rb'Q: ?quit', frames[0])
        if gravity:
            assert frames[0] != frames[1], 'gravity did not move the piece'
        else:
            assert b'Game over!' in frames[-1] and b'Q: quit' in frames[-1]
    finally:
        if child is not None and child.poll() is None:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait()
        os.close(slave)
        os.close(master)


if __name__ == '__main__':
    check_session(int(sys.argv[1]), sys.argv[2], sys.argv[3:])
