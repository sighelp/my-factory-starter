"""End-to-end checks against npm start in a 41-column, 24-row Unix PTY."""

import errno
import fcntl
import os
from pathlib import Path
import pty
import select
import signal
import struct
import subprocess
import termios
import time
import unittest
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
ROWS, COLUMNS = 24, 41
ENTER = b'\x1b[?1049h\x1b[?25l'
LEAVE = b'\x1b[?25h\x1b[?1049l'
HOME, ERASE, NEXT_ROW = b'\x1b[H', b'\x1b[J', b'\x1b[K\r\n'
BORDER = b'+' + b'-' * 32 + b'+'
CONTROLS = b'Arrows/WASD: move | R: restart | Q: quit'


class SnakeTerminalTest(unittest.TestCase):
    def setUp(self):
        self.master, slave = pty.openpty()
        self.addCleanup(os.close, self.master)
        # Disable output newline translation: the game already emits CRLF.
        attrs = termios.tcgetattr(slave)
        attrs[1] &= ~termios.OPOST
        termios.tcsetattr(slave, termios.TCSANOW, attrs)
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack('HHHH', ROWS, COLUMNS, 0, 0))
        # Put the first food immediately to the right of the starting head.
        # Subsequent food goes in the first free cell, away from that path.
        seed = "if(process.argv[1]?.endsWith('/snake.js')){let first=true;Math.random=()=>first?(first=false,334.5/637):0}"
        env = dict(os.environ, NODE_OPTIONS=f'--import=data:text/javascript,{quote(seed)}')
        try:
            self.game = subprocess.Popen(
                ['npm', 'start'], cwd=ROOT, env=env,
                stdin=slave, stdout=slave, stderr=slave, start_new_session=True,
            )
        finally:
            os.close(slave)
        self.addCleanup(self.stop_game)
        self.pending = b''

    def stop_game(self):
        if self.game.poll() is None:
            os.killpg(self.game.pid, signal.SIGKILL)
            self.game.wait(timeout=3)

    def read_through(self, marker, deadline):
        while marker not in self.pending:
            remaining = max(0, deadline - time.monotonic())
            if not select.select([self.master], [], [], remaining)[0]:
                self.fail(f'Timed out waiting for {marker!r}; pending: {self.pending!r}')
            try:
                chunk = os.read(self.master, 4096)
            except OSError as error:
                if error.errno != errno.EIO:
                    raise
                chunk = b''
            self.assertTrue(chunk, f'Terminal closed waiting for {marker!r}: {self.pending!r}')
            self.pending += chunk
        before, _, self.pending = self.pending.partition(marker)
        return before

    def frame(self, wanted):
        deadline = time.monotonic() + 5
        while True:
            self.assertEqual(self.read_through(HOME, deadline), b'')
            lines = self.read_through(ERASE, deadline).split(NEXT_ROW)
            self.assertEqual(len(lines), ROWS)
            for line in lines:
                self.assertRegex(line, rb'^[ -~]+$')  # No hidden cursor moves or line breaks.
                self.assertLess(len(line), COLUMNS)  # No terminal auto-wrap.
            self.assertEqual(lines[1], BORDER)
            self.assertEqual(lines[-2:], [BORDER, CONTROLS])
            for row in lines[2:-2]:
                self.assertRegex(row, rb'^\|[ @o*]{32}\|$')
            self.assertRegex(lines[0], rb'^Score: \d+ \| (Ready|Playing|Game over|You win!)$')
            if lines[0] == wanted:
                return b'\n'.join(lines[2:-2])
            self.assertLess(time.monotonic(), deadline, f'Never saw {wanted!r}')

    def test_play_growth_game_over_restart_and_quit(self):
        self.read_through(ENTER, time.monotonic() + 5)
        ready = self.frame(b'Score: 0 | Ready')
        self.assertIn(b'oo@*', ready)
        os.write(self.master, b'd')
        playing = self.frame(b'Score: 1 | Playing')
        self.assertIn(b'ooo@', playing)
        self.assertEqual(playing.count(b'*'), 1)
        over = self.frame(b'Score: 1 | Game over')
        self.assertIn(b'ooo@|', over)
        os.write(self.master, b'r')
        restarted = self.frame(b'Score: 0 | Ready')
        self.assertIn(b'oo@', restarted)
        self.assertNotIn(b'ooo', restarted)
        os.write(self.master, b'\x1b[A')
        turned = self.frame(b'Score: 0 | Playing')
        self.assertEqual(turned.splitlines()[9][17:18], b'@')
        os.write(self.master, b'q')
        self.read_through(LEAVE, time.monotonic() + 5)
        self.assertEqual(self.game.wait(timeout=5), 0)


if __name__ == '__main__':
    unittest.main()
