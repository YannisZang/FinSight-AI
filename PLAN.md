# finance AI platform

## current phase
collecting stock data for training a ML/AI model

## tasks
- fetch nasdaq100 stock date from alpha vantage API. store these data in csv or json. the stock symbols can ben found under backend/ml-ai/data. if there is no yaml file, run py to fetch.
- https://www.alphavantage.co/documentation/#, this is the alpha vantage spi documentation, you need to weekly stock data, from 2019 to 2025. 2019 - 2023 is training data, 2024 is validation data, 2025 is testing data.
- need to fetch weekly adjusted data, including open, high, low, close, volume
- nned to fetch weekly technical indicator data, includeing RSI, MACDEXT, EMA, ROC, ATR. All data should be weekly.
- these tasks should be implemented under /backend/ml-ai/data, using python.

## next phase
processing these data to make ti ready for training