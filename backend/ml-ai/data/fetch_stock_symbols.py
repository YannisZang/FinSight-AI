from __future__ import annotations

import argparse
from io import StringIO
from pathlib import Path
from urllib.request import Request, urlopen

from market_data import SYMBOLS_FILE, pandas_module, save_symbols


def fetch_nasdaq100_symbols() -> list[str]:
    pd = pandas_module()
    request = Request(
        "https://en.wikipedia.org/wiki/Nasdaq-100",
        headers={"User-Agent": "Mozilla/5.0 FinSightAI/0.1"},
    )
    with urlopen(request, timeout=45) as response:
        html = response.read().decode("utf-8")

    tables = pd.read_html(StringIO(html))

    for table in tables:
        ticker_column = next(
            (column for column in ("Ticker", "Symbol") if column in table.columns),
            None,
        )
        if ticker_column:
            symbols = table[ticker_column].astype(str).tolist()
            return sorted(symbol.replace(".", "-").strip().upper() for symbol in symbols)

    raise RuntimeError("Nasdaq-100 ticker table not found")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Fetch Nasdaq-100 symbols and write them to YAML."
    )
    parser.add_argument(
        "--output",
        default=str(SYMBOLS_FILE),
        help="YAML output path. Defaults to data/nasdaq100.yml.",
    )
    return parser


def main() -> None:
    args = build_parser().parse_args()
    symbols = fetch_nasdaq100_symbols()
    output = Path(args.output).resolve()
    save_symbols(symbols, output)
    print(f"Saved {len(symbols)} symbols to {output}")


if __name__ == "__main__":
    main()
