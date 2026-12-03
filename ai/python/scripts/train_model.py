from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.model import train_and_save  # noqa: E402


def main() -> None:
    result = train_and_save()
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
