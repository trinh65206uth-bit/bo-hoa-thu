"""Start the Python bouquet app locally and open a public HTTPS link to send immediately.

Uses Windows' built-in OpenSSH client (ssh.exe) with localhost.run — no extra
installations or accounts needed. Your girlfriend simply taps the printed
https://... link on her phone or browser to open the bouquet right away.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
import threading
import time

import uvicorn

from app import app


def _run_server(port: int) -> None:
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


def main() -> None:
    port = 8000
    server_thread = threading.Thread(target=_run_server, args=(port,), daemon=True)
    server_thread.start()
    time.sleep(1.0)

    print("=" * 64)
    print("  BO HOA VE BOI TEN THU - DANG KHOI TAO LINK GUI NGUOI YEU")
    print("=" * 64)
    print(f"  Link cuc bo (xem truoc): http://127.0.0.1:{port}")

    ssh_bin = shutil.which("ssh")
    if not ssh_bin:
        print("\n  Khong tim thay ssh.exe tren may. Ban co the deploy len Render/HF Spaces.")
        print("  Nhan Ctrl+C de dung chuong trinh.")
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            return

    print("  Dang tao link cong khai HTTPS (khong can cai dat gi cho nguoi nhan)...\n")

    cmd = [
        ssh_bin,
        "-o",
        "StrictHostKeyChecking=accept-new",
        "-o",
        "ServerAliveInterval=30",
        "-R",
        f"80:127.0.0.1:{port}",
        "nokey@localhost.run",
    ]

    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    url_pattern = re.compile(r"https://[a-zA-Z0-9.-]+\.(?:lhr\.life|localhost\.run)")
    shown = False
    try:
        assert proc.stdout is not None
        for line in proc.stdout:
            match = url_pattern.search(line)
            if match and not shown:
                shown = True
                public_url = match.group(0)
                print("  >>> LINK CONG KHAI GUI NGUOI YEU (NHAN LA CHAY NGAY):")
                print(f"      {public_url}\n")
                print("  Meo: Ban co the mo link nay, bam 'Tao link' de doi loi chuc")
                print("       va copy link /g/... gui qua Zalo / Messenger.")
                print("  Giu cua so nay mo khi nguoi ay dang xem hoa. Nhan Ctrl+C de tat.\n")
    except KeyboardInterrupt:
        pass
    finally:
        proc.terminate()


if __name__ == "__main__":
    main()
