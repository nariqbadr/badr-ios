"""IPv4 first for every address looked up (imported once by each script). 14–15 Dec: the site's IPv6 address had no route on
the runners — a call that failed on IPv4 reported «Network is unreachable» from the IPv6 one tried after it."""
import socket
if not getattr(socket, '_bz4', False):
    _g = socket.getaddrinfo
    socket.getaddrinfo = lambda *a, **k: sorted(_g(*a, **k), key=lambda x: x[0] != socket.AF_INET)
    socket._bz4 = True
