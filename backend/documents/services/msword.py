"""Convert DOC/DOCX to PDF by driving the Microsoft Word installed on this Windows machine."""
import base64
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

# One conversion at a time: Word automation is not safe to run in parallel, and the timeout
# cleanup relies on every automated Word started since then being ours.
_lock = threading.Lock()

# Macros are force-disabled (3). The dummy password makes a protected file fail instead of
# opening a prompt nobody can answer; Word ignores it for unprotected files.
_CONVERT = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$word = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3
  $doc = $word.Documents.Open($env:WORD_SOURCE, $false, $true, $false, 'x')
  $doc.ExportAsFixedFormat($env:WORD_TARGET, 17)
  $doc.Close([ref]0)
  New-Item -ItemType File -Path $env:WORD_DONE | Out-Null
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
} finally {
  if ($word) { $word.Quit([ref]0) }
}
"""

# Word runs outside our process tree, so killing PowerShell leaves it alive. "-Embedding" marks
# instances started by automation; a Word window opened by a person does not have it.
_KILL_STUCK = r"""
$since = [DateTimeOffset]::FromUnixTimeSeconds([long]$env:WORD_SINCE).LocalDateTime
Get-CimInstance Win32_Process -Filter "Name='WINWORD.EXE'" |
  Where-Object { $_.CommandLine -like '*-Embedding*' -and $_.CreationDate -ge $since } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
"""


def is_available() -> bool:
    if sys.platform != "win32":
        return False
    import winreg

    try:
        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, r"Word.Application\CLSID"))
    except OSError:
        return False
    return True


def _powershell(script: str, timeout: float, **env) -> None:
    encoded = base64.b64encode(script.encode("utf-16-le")).decode()
    subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        check=True, capture_output=True, timeout=timeout, env={**os.environ, **env}, creationflags=NO_WINDOW,
    )


def _run(source: Path, target: Path, done: Path, timeout: float, errors: list) -> None:
    """Convert and close Word, then release the lock. Runs in its own thread."""
    try:
        since = int(time.time())
        try:
            _powershell(_CONVERT, timeout, WORD_SOURCE=str(source), WORD_TARGET=str(target), WORD_DONE=str(done))
        except subprocess.TimeoutExpired:
            try:
                _powershell(_KILL_STUCK, 20, WORD_SINCE=str(since))
            except (subprocess.SubprocessError, OSError):
                pass  # the timeout is the error worth reporting
            raise
    except Exception as e:
        errors.append(e)
    finally:
        _lock.release()


def convert(source: Path, target: Path, timeout: float) -> None:
    """Write `target` as PDF. Raises subprocess.TimeoutExpired, CalledProcessError or OSError.

    Returns as soon as the PDF is complete: Word takes seconds to close, and that finishes in
    the background while the lock keeps the next conversion waiting.
    """
    if not _lock.acquire(timeout=timeout):
        raise subprocess.TimeoutExpired("word", timeout)
    done = target.with_suffix(".done")
    errors = []
    thread = threading.Thread(target=_run, args=(source, target, done, timeout, errors))
    try:
        thread.start()
    except RuntimeError:
        _lock.release()
        raise
    while thread.is_alive() and not done.exists():
        thread.join(0.05)
    if errors and not done.exists():
        raise errors[0]
