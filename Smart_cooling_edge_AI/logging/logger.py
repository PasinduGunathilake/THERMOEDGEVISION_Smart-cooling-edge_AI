import logging
import sys
from pathlib import Path
from datetime import datetime

# Single shared timestamp & handlers for the entire application run
_RUN_TIMESTAMP = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
_SHARED_HANDLERS = None
_DB_LOG_SINK = None


class MongoDBLogHandler(logging.Handler):
    """Forwards WARNING, ERROR, and CRITICAL logs to the registered async MongoDB sink."""

    def emit(self, record: logging.LogRecord) -> None:
        if _DB_LOG_SINK is None or record.name == "DatabaseLogger":
            return
        try:
            ts = datetime.fromtimestamp(record.created).strftime("%Y-%m-%d %H:%M:%S")
            msg = record.getMessage()
            if record.exc_info:
                msg = f"{msg} | {self.formatException(record.exc_info).splitlines()[-1]}"
            _DB_LOG_SINK(
                level=record.levelname,
                module=record.name,
                func_name=record.funcName,
                line_no=record.lineno,
                message=msg,
                timestamp_str=ts,
            )
        except Exception:
            pass


def register_db_log_sink(sink_fn) -> None:
    """Registers an async DB logging callback without creating a circular import."""
    global _DB_LOG_SINK
    _DB_LOG_SINK = sink_fn


def _get_shared_handlers():
    global _SHARED_HANDLERS
    if _SHARED_HANDLERS is not None:
        return _SHARED_HANDLERS

    project_root = Path(__file__).resolve().parent.parent.parent
    log_dir = project_root / "logs"
    log_dir.mkdir(exist_ok=True)

    full_log_path = log_dir / f"log_{_RUN_TIMESTAMP}.log"
    main_log_path = log_dir / "system_execution.log"

    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)-8s | %(name)s:%(funcName)s:%(lineno)d - %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(formatter)

    file_handler = logging.FileHandler(full_log_path, encoding="utf-8")
    file_handler.setLevel(logging.INFO)
    file_handler.setFormatter(formatter)

    main_file_handler = logging.FileHandler(main_log_path, encoding="utf-8")
    main_file_handler.setLevel(logging.INFO)
    main_file_handler.setFormatter(formatter)

    mongo_handler = MongoDBLogHandler()
    mongo_handler.setLevel(logging.WARNING)

    _SHARED_HANDLERS = [console_handler, file_handler, main_file_handler, mongo_handler]
    return _SHARED_HANDLERS


def get_logger(name: str):
    """
    Centralized logger sharing a single timestamped run log file,
    system_execution.log, console output, and async MongoDB error handler.
    """
    logger = logging.getLogger(name)

    if logger.hasHandlers():
        return logger

    logger.setLevel(logging.INFO)
    logger.propagate = False

    for handler in _get_shared_handlers():
        logger.addHandler(handler)

    return logger
