"""Start the packaged application on a free loopback port."""
from pathlib import Path
import os
import socket
import threading
import time
import webbrowser
import uvicorn


def main():
    os.chdir(Path(__file__).resolve().parent)
    print(f"Running project: {Path.cwd()}", flush=True)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        for port in range(8130, 8160):
            try:
                listener.bind(("127.0.0.1", port))
                break
            except OSError:
                continue
        else:
            listener.bind(("127.0.0.1", 0))
        address = f"http://127.0.0.1:{listener.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config("backend.app:app"))
        def open_when_ready():
            while not server.started and not server.should_exit:
                time.sleep(0.1)
            if server.started:
                print(f"Open {address} in your browser. Press Ctrl+C here to stop.", flush=True)
                if os.getenv("OPEN_BROWSER", "1") == "1":
                    webbrowser.open(address)
        threading.Thread(target=open_when_ready, daemon=True).start()
        server.run(sockets=[listener])


if __name__ == "__main__":
    main()

