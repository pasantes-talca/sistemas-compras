import logging
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from documents.services import delivery

logger = logging.getLogger(__name__)

MAX_BACKOFF_SECONDS = 60


class Command(BaseCommand):
    help = "Email the pending invoice deliveries, oldest first. Runs until interrupted (Ctrl+C)."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Send what is pending, then exit.")
        parser.add_argument("--interval", type=float, default=2, help="Seconds between polls when idle (default 2).")

    def handle(self, *args, once, interval, **options):
        try:
            if once:
                while self._send_one():
                    pass
                return
            self.stdout.write("Waiting for pending deliveries. Press Ctrl+C to stop.")
            backoff = interval
            while True:
                # Drops connections that expired or broke, so the next query opens a new one.
                close_old_connections()
                try:
                    sent_one = self._send_one()
                except Exception:
                    # Growing pause: a row whose result cannot be saved stays pending and would be re-sent.
                    logger.exception("Delivery worker error; retrying in %s s", backoff)
                    time.sleep(backoff)
                    backoff = min(backoff * 2, MAX_BACKOFF_SECONDS)
                    continue
                backoff = interval
                if not sent_one:
                    time.sleep(interval)
        except KeyboardInterrupt:
            self.stdout.write("Stopped.")

    def _send_one(self) -> bool:
        attempt = delivery.send_next()
        if attempt is None:
            return False
        self.stdout.write(f"Delivery {attempt.pk}: {attempt.status}")
        return True
