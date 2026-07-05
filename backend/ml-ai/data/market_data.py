from __future__ import annotations

import json
import re
import time
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import urlopen

try:
    import yaml
except ImportError:  # pragma: no cover - fallback keeps simple YAML lists usable.
    yaml = None


ALPHA_VANTAGE_URL = "https://www.alphavantage.co/query"
DATA_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = DATA_DIR.parents[2]
ROOT_ENV_FILE = PROJECT_ROOT / ".env"
SYMBOLS_FILE = DATA_DIR / "nasdaq100.yml"
START_DATE = date(2019, 1, 1)
END_DATE = date(2025, 12, 31)

INDICATOR_CONFIGS = {
    "RSI": {
        "function": "RSI",
        "interval": "weekly",
        "time_period": "14",
        "series_type": "close",
    },
    "MACDEXT": {
        "function": "MACDEXT",
        "interval": "weekly",
        "series_type": "close",
        "fastperiod": "12",
        "slowperiod": "26",
        "signalperiod": "9",
        "fastmatype": "0",
        "slowmatype": "0",
        "signalmatype": "0",
    },
    "EMA": {
        "function": "EMA",
        "interval": "weekly",
        "time_period": "20",
        "series_type": "close",
    },
    "ROC": {
        "function": "ROC",
        "interval": "weekly",
        "time_period": "10",
        "series_type": "close",
    },
    "ATR": {
        "function": "ATR",
        "interval": "weekly",
        "time_period": "14",
    },
}


def redact_provider_message(message: str) -> str:
    return re.sub(r"API key as [A-Za-z0-9_-]+", "API key as [REDACTED]", message)


def pandas_module():
    try:
        import pandas as pd
    except ImportError as error:
        raise RuntimeError(
            "pandas is required for data collection. Run "
            "`pip install -r backend/ml-ai/requirements.txt` first."
        ) from error

    return pd


# def save_symbols(symbols: list[str], filename: Path = SYMBOLS_FILE) -> None:
#     filename.parent.mkdir(parents=True, exist_ok=True)

#     if yaml is not None:
#         with filename.open("w", encoding="utf-8") as file:
#             yaml.safe_dump({"symbols": symbols}, file, sort_keys=False)
#         return

#     lines = ["symbols:"] + [f"  - {symbol}" for symbol in symbols]
#     filename.write_text("\n".join(lines) + "\n", encoding="utf-8")


def load_symbols(filename: Path = SYMBOLS_FILE) -> list[str]:
    if not filename.exists():
        raise FileNotFoundError(
            f"{filename} does not exist. Run "
            "`python data/fetch_stock_symbols.py` first."
        )

    text = filename.read_text(encoding="utf-8")
    if yaml is not None:
        loaded = yaml.safe_load(text) or {}
        symbols = loaded.get("symbols", [])
    else:
        symbols = [
            line.split("-", 1)[1].strip()
            for line in text.splitlines()
            if line.lstrip().startswith("-")
        ]

    if not symbols:
        raise RuntimeError(f"No symbols found in {filename}")

    return sorted(str(symbol).replace(".", "-").strip().upper() for symbol in symbols)


def alpha_vantage_query(params: dict[str, str], api_key: str) -> dict[str, Any]:
    query = {
        "apikey": api_key,
        "datatype": "json",
        **params,
    }
    url = f"{ALPHA_VANTAGE_URL}?{urlencode(query)}"

    with urlopen(url, timeout=45) as response:
        payload = json.loads(response.read().decode("utf-8"))

    for key in ("Error Message", "Note", "Information"):
        if key in payload:
            message = redact_provider_message(str(payload[key]))
            raise RuntimeError(f"Alpha Vantage returned {key}: {message}")

    return payload


def date_filtered_frame(rows: dict[str, dict[str, str]]) -> Any:
    pd = pandas_module()
    frame = pd.DataFrame.from_dict(rows, orient="index")
    frame.index.name = "date"
    frame = frame.reset_index()
    frame["date"] = pd.to_datetime(frame["date"]).dt.date
    frame = frame[(frame["date"] >= START_DATE) & (frame["date"] <= END_DATE)]
    return frame.sort_values("date").reset_index(drop=True)


def parse_weekly_adjusted(payload: dict[str, Any]) -> Any:
    pd = pandas_module()
    rows = payload.get("Weekly Adjusted Time Series")
    if not isinstance(rows, dict):
        raise RuntimeError("Missing Weekly Adjusted Time Series in Alpha Vantage response")

    frame = date_filtered_frame(rows)
    frame = frame.rename(
        columns={
            "1. open": "open",
            "2. high": "high",
            "3. low": "low",
            "4. close": "close",
            "5. adjusted close": "adjusted_close",
            "6. volume": "volume",
            "7. dividend amount": "dividend_amount",
        }
    )

    numeric_columns = [
        "open",
        "high",
        "low",
        "close",
        "adjusted_close",
        "volume",
        "dividend_amount",
    ]
    for column in numeric_columns:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")

    return frame[["date", *numeric_columns]]


def parse_indicator(payload: dict[str, Any], indicator: str) -> Any:
    pd = pandas_module()
    data_key = next(
        (
            key
            for key in payload
            if key.lower().startswith("technical analysis")
            and isinstance(payload[key], dict)
        ),
        None,
    )
    if data_key is None:
        raise RuntimeError(f"Missing technical analysis data for {indicator}")

    frame = date_filtered_frame(payload[data_key])
    renamed = {
        column: f"{indicator.lower()}_{column.lower().replace(' ', '_')}"
        for column in frame.columns
        if column != "date"
    }
    frame = frame.rename(columns=renamed)

    for column in renamed.values():
        frame[column] = pd.to_numeric(frame[column], errors="coerce")

    return frame[["date", *renamed.values()]]


def fetch_symbol_market_data(
    symbol: str,
    api_key: str,
    output_dir: Path,
    sleep_seconds: float,
    force: bool,
) -> Any:
    pd = pandas_module()
    symbol_dir = output_dir / "raw" / symbol
    symbol_dir.mkdir(parents=True, exist_ok=True)
    merged_path = output_dir / "merged" / f"{symbol}.csv"
    merged_path.parent.mkdir(parents=True, exist_ok=True)

    if merged_path.exists() and not force:
        return pd.read_csv(merged_path, parse_dates=["date"])

    weekly_path = symbol_dir / "weekly_adjusted.csv"
    if weekly_path.exists() and not force:
        weekly = pd.read_csv(weekly_path, parse_dates=["date"])
    else:
        payload = alpha_vantage_query(
            {"function": "TIME_SERIES_WEEKLY_ADJUSTED", "symbol": symbol},
            api_key,
        )
        weekly = parse_weekly_adjusted(payload)
        weekly.to_csv(weekly_path, index=False)
        time.sleep(sleep_seconds)

    merged = weekly.copy()
    for indicator, params in INDICATOR_CONFIGS.items():
        indicator_path = symbol_dir / f"{indicator.lower()}.csv"
        if indicator_path.exists() and not force:
            indicator_frame = pd.read_csv(indicator_path, parse_dates=["date"])
        else:
            payload = alpha_vantage_query({"symbol": symbol, **params}, api_key)
            indicator_frame = parse_indicator(payload, indicator)
            indicator_frame.to_csv(indicator_path, index=False)
            time.sleep(sleep_seconds)

        merged = merged.merge(indicator_frame, on="date", how="left")

    merged.insert(0, "ticker", symbol)
    merged.to_csv(merged_path, index=False)
    return merged


def split_name(row_date: date) -> str | None:
    if START_DATE <= row_date <= date(2023, 12, 31):
        return "train"
    if date(2024, 1, 1) <= row_date <= date(2024, 12, 31):
        return "validation"
    if date(2025, 1, 1) <= row_date <= END_DATE:
        return "test"
    return None


def write_dataset_splits(frames: list[Any], output_dir: Path) -> dict[str, int]:
    if not frames:
        return {"train": 0, "validation": 0, "test": 0}

    pd = pandas_module()
    dataset = pd.concat(frames, ignore_index=True)
    dataset["date"] = pd.to_datetime(dataset["date"]).dt.date
    dataset["split"] = dataset["date"].map(split_name)
    dataset = dataset.dropna(subset=["split"]).sort_values(["ticker", "date"])

    splits_dir = output_dir / "splits"
    splits_dir.mkdir(parents=True, exist_ok=True)

    counts: dict[str, int] = {}
    for split in ("train", "validation", "test"):
        split_frame = dataset[dataset["split"] == split]
        split_frame.to_csv(splits_dir / f"{split}.csv", index=False)
        counts[split] = int(len(split_frame))

    dataset.to_csv(output_dir / "nasdaq100_weekly_2019_2025.csv", index=False)
    return counts


def load_all_merged_frames(output_dir: Path) -> list[Any]:
    pd = pandas_module()
    merged_dir = output_dir / "merged"
    if not merged_dir.exists():
        return []

    frames = []
    for csv_path in sorted(merged_dir.glob("*.csv")):
        frames.append(pd.read_csv(csv_path, parse_dates=["date"]))

    return frames
