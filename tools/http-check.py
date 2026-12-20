from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from subprocess import run
with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='site')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    run(['node','tools/check.cjs',f'http://127.0.0.1:{server.server_port}/'],check=True)
    server.shutdown()
