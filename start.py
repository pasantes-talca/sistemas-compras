"""Run the backend, the email worker and the frontend together in one window (development)."""
import os
import signal
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

# Change the ports here.
FRONTEND_PORT = 5173
BACKEND_PORT = 8000

ROOT = Path(__file__).resolve().parent
BACKEND, FRONTEND = ROOT / "backend", ROOT / "frontend"
URL = f"http://localhost:{FRONTEND_PORT}"
PORTS = {"backend": BACKEND_PORT, "frontend": FRONTEND_PORT}
MANAGE = [sys.executable, "manage.py"]
COMMANDS = {
    "backend": (MANAGE + ["runserver", str(BACKEND_PORT)], BACKEND),
    "email worker": (MANAGE + ["send_deliveries"], BACKEND),
    "frontend": (["node", "node_modules/vite/bin/vite.js", "--port", str(FRONTEND_PORT), "--strictPort"], FRONTEND),
}


def environment() -> dict:
    """Tell each side where the other one is. Default ports keep whatever backend/.env says."""
    env = {**os.environ, "PYTHONUNBUFFERED": "1"}
    if BACKEND_PORT != 8000:
        env["VITE_API_URL"] = f"http://localhost:{BACKEND_PORT}/api"
    if FRONTEND_PORT != 5173:
        origins = f"{URL},http://127.0.0.1:{FRONTEND_PORT}"
        env.update(CORS_ALLOWED_ORIGINS=origins, WEBAUTHN_ORIGINS=origins)
    return env


def is_open(port: int) -> bool:
    try:
        socket.create_connection(("localhost", port), timeout=1).close()
    except OSError:
        return False
    return True


def stop(processes: dict) -> None:
    # Ctrl+C already reached every process in this window; force only what is still running.
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline and any(p.poll() is None for p in processes.values()):
        time.sleep(0.2)
    for process in processes.values():
        if process.poll() is None:
            # /T: the Django autoreloader runs the server in a child process.
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(process.pid)], capture_output=True)


def main() -> int:
    busy = [str(port) for port in PORTS.values() if is_open(port)]
    if busy:
        print(f"El sistema ya está abierto o el puerto {', '.join(busy)} está ocupado.")
        return 1
    signal.signal(signal.SIGBREAK, signal.default_int_handler)
    processes, ready = {}, False
    env = environment()
    try:
        for name, (command, cwd) in COMMANDS.items():
            processes[name] = subprocess.Popen(command, cwd=cwd, env=env)
        while True:
            for name, process in processes.items():
                if process.poll() is not None:
                    print(f"\nSe detuvo '{name}' (código {process.returncode}). Se cierra todo el sistema.")
                    return 1
            if not ready and all(is_open(port) for port in PORTS.values()):
                ready = True
                print(f"\nSistema listo: {URL}\nPara apagarlo, cierre esta ventana o presione Ctrl+C.\n")
                if "--no-browser" not in sys.argv:
                    webbrowser.open(URL)
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nCerrando el sistema...")
        return 0
    finally:
        stop(processes)


if __name__ == "__main__":
    sys.exit(main())
