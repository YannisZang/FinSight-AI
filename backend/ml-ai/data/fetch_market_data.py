from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from market_data import (
    DATA_DIR,
    END_DATE,
    INDICATOR_CONFIGS,
    ROOT_ENV_FILE,
    START_DATE,
    SYMBOLS_FILE,
    fetch_symbol_market_data,
    load_all_merged_frames,
    load_symbols,
    write_dataset_splits,
)


def parse_env_value(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
        return value[1:-1]
    return value


def load_root_env_key(env_file: Path = ROOT_ENV_FILE) -> str | None:
    if not env_file.exists():
        return None

    for line in env_file.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue

        key, value = stripped.split("=", 1)
        if key.strip() == "ALPHA_VANTAGE_API_KEY":
            return parse_env_value(value)

    return None


def collect_data(args: argparse.Namespace) -> None:
    api_key = args.api_key or os.getenv("ALPHA_VANTAGE_API_KEY") or load_root_env_key()
    if not api_key:
        raise RuntimeError(
            "Set ALPHA_VANTAGE_API_KEY in the root .env, export it, or pass --api-key"
        )

    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    symbols = load_symbols(Path(args.symbols_file).resolve())
    if args.symbol_limit:
        symbols = symbols[: args.symbol_limit]

    collected_symbols = []
    failures: dict[str, str] = {}

    for index, symbol in enumerate(symbols, start=1):
        print(f"[{index}/{len(symbols)}] fetching {symbol}")
        try:
            fetch_symbol_market_data(
                symbol=symbol,
                api_key=api_key,
                output_dir=output_dir,
                sleep_seconds=args.sleep_seconds,
                force=args.force,
            )
            collected_symbols.append(symbol)
        except Exception as error:  # noqa: BLE001 - keep the batch moving.
            failures[symbol] = str(error)
            print(f"  failed: {error}")

    merged_frames = load_all_merged_frames(output_dir)
    counts = write_dataset_splits(merged_frames, output_dir)
    summary = {
        "symbols_requested": len(symbols),
        "symbols_collected": len(collected_symbols),
        "symbols_in_combined_dataset": len(merged_frames),
        "failures": failures,
        "split_row_counts": counts,
        "date_range": {
            "start": START_DATE.isoformat(),
            "end": END_DATE.isoformat(),
            "train": "2019-01-01..2023-12-31",
            "validation": "2024-01-01..2024-12-31",
            "test": "2025-01-01..2025-12-31",
        },
        "indicator_parameters": INDICATOR_CONFIGS,
    }
    (output_dir / "collection_summary.json").write_text(
        json.dumps(summary, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(summary, indent=2))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Fetch Nasdaq-100 weekly Alpha Vantage market data."
    )
    parser.add_argument(
        "--api-key",
        help="Alpha Vantage API key. Defaults to env var, then root .env.",
    )
    parser.add_argument(
        "--symbols-file",
        default=str(SYMBOLS_FILE),
        help="YAML file containing a top-level symbols list.",
    )
    parser.add_argument(
        "--output-dir",
        default=str(DATA_DIR / "stock"),
        help="Directory for raw, merged, and split CSV outputs.",
    )
    parser.add_argument(
        "--sleep-seconds",
        type=float,
        default=12.0,
        help="Delay after each Alpha Vantage request. Free keys usually need 12s.",
    )
    parser.add_argument(
        "--symbol-limit",
        type=int,
        help="Limit symbols for smoke tests or partial collection.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Refetch files that already exist.",
    )
    return parser


if __name__ == "__main__":
    collect_data(build_parser().parse_args())
