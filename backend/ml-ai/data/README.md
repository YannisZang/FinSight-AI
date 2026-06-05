# ML training data collection

This directory contains the Nasdaq-100 data collection scripts for the current
training-data phase. The workflow is split into two tasks: collect ticker symbols
first, then fetch weekly Alpha Vantage data for whichever tickers are enabled in
`data/nasdaq100.yml`.

## 1. Fetch symbols

Run this when `data/nasdaq100.yml` is missing or you want to refresh the
Nasdaq-100 ticker list:

```bash
cd backend/ml-ai
python data/fetch_stock_symbols.py
```

The script writes:

```text
data/nasdaq100.yml
```

## 2. Choose tickers

Edit `data/nasdaq100.yml` and leave only the tickers you want to fetch
uncommented.

Example:

```yaml
symbols:
  - AAPL
  - ABNB
  # - ADBE
  # - ADI
```

`fetch_market_data.py` reads this file by default. Commented symbols are ignored.

## 3. Fetch market data

The script reads `ALPHA_VANTAGE_API_KEY` from the project-root `.env`. An
exported environment variable or `--api-key` overrides the `.env` value.

```bash
cd backend/ml-ai
python data/fetch_market_data.py
```

By default, output goes to:

```text
data/stock
```

Use `--force` to refetch files that already exist. Without `--force`, existing
per-ticker files are reused.

## Outputs

- `data/stock/raw/<TICKER>/weekly_adjusted.csv`
- `data/stock/raw/<TICKER>/rsi.csv`
- `data/stock/raw/<TICKER>/macdext.csv`
- `data/stock/raw/<TICKER>/ema.csv`
- `data/stock/raw/<TICKER>/roc.csv`
- `data/stock/raw/<TICKER>/atr.csv`
- `data/stock/merged/<TICKER>.csv`
- `data/stock/splits/train.csv` for 2019-2023 rows
- `data/stock/splits/validation.csv` for 2024 rows
- `data/stock/splits/test.csv` for 2025 rows
- `data/stock/nasdaq100_weekly_2019_2025.csv`
- `data/stock/collection_summary.json`

Raw and merged ticker files are stored separately per ticker, so fetching ABNB
does not overwrite AAPL:

```text
data/stock/raw/AAPL/...
data/stock/raw/ABNB/...
data/stock/merged/AAPL.csv
data/stock/merged/ABNB.csv
```

After each run, the combined dataset and split files are rebuilt from every
existing `data/stock/merged/*.csv` file. That means adding a new ticker keeps
previously fetched tickers in:

```text
data/stock/nasdaq100_weekly_2019_2025.csv
data/stock/splits/train.csv
data/stock/splits/validation.csv
data/stock/splits/test.csv
```

## Date splits

- Training: 2019-01-01 through 2023-12-31
- Validation: 2024-01-01 through 2024-12-31
- Testing: 2025-01-01 through 2025-12-31

## Notes

Use `python data/fetch_market_data.py --symbol-limit 2` for a smoke test. The
default `--sleep-seconds 12` is intentionally conservative for Alpha Vantage
free-tier rate limits.
