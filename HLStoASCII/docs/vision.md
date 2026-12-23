#HLStoASCII

This is an executable program to be run on a remote linux-based server.

The binary will take a HTTP Live Streaming (HLS) .m3u8 file (e.g. master.m3u8, index.m3u8) and fetch that live stream, decode the video and convert to an ASCII representation of the video I-frames (picture frames), and display that ASCII representation of the picture frames in the terminal.

The binary will continue to run until either the live stream ends or the program is interrupted (e.g. SIGINT, SIGTERM).