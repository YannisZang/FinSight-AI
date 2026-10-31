from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from fastapi import HTTPException

from app.models.schemas import ClassificationResponse, utc_now


ML_AI_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ARTIFACT_PATH = ML_AI_ROOT / "artifacts" / "finsight_best_weekly_stock_model_v1.joblib"
DEFAULT_DATA_PATH = ML_AI_ROOT / "data" / "stock" / "nasdaq100_weekly_2019_2025.csv"


def _safe_divide(numerator: pd.Series, denominator: pd.Series) -> pd.Series:
    result = numerator / denominator.replace(0, np.nan)
    return result.replace([np.inf, -np.inf], np.nan)


def _engineer_features(frame: pd.DataFrame) -> pd.DataFrame:
    df = frame.copy().sort_values(["ticker", "date"]).reset_index(drop=True)
    grouped = df.groupby("ticker", group_keys=False)

    for lag in (1, 2, 4, 8, 12, 26):
        df[f"return_{lag}w"] = grouped["adjusted_close"].pct_change(lag, fill_method=None)

    df["weekly_range"] = _safe_divide(df["high"] - df["low"], df["close"])
    df["open_to_close"] = _safe_divide(df["close"] - df["open"], df["open"])
    df["close_to_high"] = _safe_divide(df["high"] - df["close"], df["close"])
    df["close_to_low"] = _safe_divide(df["close"] - df["low"], df["close"])

    one_week_return = df["return_1w"]
    df["volatility_4w"] = one_week_return.groupby(df["ticker"]).transform(
        lambda values: values.rolling(4, min_periods=4).std()
    )
    df["volatility_12w"] = one_week_return.groupby(df["ticker"]).transform(
        lambda values: values.rolling(12, min_periods=8).std()
    )

    previous_volume = grouped["volume"].shift(1)
    rolling_volume = grouped["volume"].transform(lambda values: values.rolling(12, min_periods=4).mean())
    rolling_volume_std = grouped["volume"].transform(lambda values: values.rolling(12, min_periods=4).std())
    df["volume_change_1w"] = _safe_divide(df["volume"], previous_volume) - 1
    df["relative_volume"] = _safe_divide(df["volume"], rolling_volume)
    df["volume_zscore"] = _safe_divide(df["volume"] - rolling_volume, rolling_volume_std)

    df["rsi"] = df["rsi_rsi"]
    df["roc"] = df["roc_roc"]
    df["price_vs_ema"] = _safe_divide(df["close"], df["ema_ema"]) - 1
    df["macd_percent"] = _safe_divide(df["macdext_macd"], df["close"])
    df["signal_percent"] = _safe_divide(df["macdext_macd_signal"], df["close"])
    df["hist_percent"] = _safe_divide(df["macdext_macd_hist"], df["close"])
    df["atr_percent"] = _safe_divide(df["atr_atr"], df["close"])
    df["macd_above_signal"] = (df["macdext_macd"] > df["macdext_macd_signal"]).astype(float)
    df["has_dividend"] = (df["dividend_amount"] > 0).astype(float)
    df["dividend_percent"] = _safe_divide(df["dividend_amount"], df["close"])

    for source, output in (
        ("return_1w", "weekly_return_rank"),
        ("return_4w", "momentum_4w_rank"),
        ("rsi", "rsi_rank"),
        ("relative_volume", "relative_volume_rank"),
    ):
        df[output] = df.groupby("date")[source].rank(pct=True)

    return df


@lru_cache(maxsize=1)
def _load_runtime() -> tuple[dict, pd.DataFrame]:
    if not DEFAULT_ARTIFACT_PATH.exists():
        raise RuntimeError(f"Model artifact not found: {DEFAULT_ARTIFACT_PATH}")
    if not DEFAULT_DATA_PATH.exists():
        raise RuntimeError(f"Inference data not found: {DEFAULT_DATA_PATH}")

    artifact = joblib.load(DEFAULT_ARTIFACT_PATH)
    raw = pd.read_csv(DEFAULT_DATA_PATH, parse_dates=["date"])
    features = _engineer_features(raw)
    return artifact, features


def _return_to_label(predicted_return: float, thresholds: dict[str, float]) -> str:
    if predicted_return <= thresholds["q20"]:
        return "AVOID"
    if predicted_return <= thresholds["q50"]:
        return "WATCH"
    if predicted_return < thresholds["q80"]:
        return "HOLD"
    return "BUY"


def _prediction_confidence(predicted_return: float, thresholds: dict[str, float], validation_mae: float) -> float:
    boundaries = np.array([thresholds["q20"], thresholds["q50"], thresholds["q80"]], dtype=float)
    distance = float(np.min(np.abs(boundaries - predicted_return)))
    scale = max(float(validation_mae), 0.01)
    return round(float(np.clip(0.5 + (distance / (2 * scale)), 0.5, 0.95)), 4)


def classify_ticker(ticker: str) -> ClassificationResponse:
    normalized = ticker.strip().upper()

    try:
        artifact, features = _load_runtime()
    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

    ticker_rows = features[features["ticker"] == normalized]
    if ticker_rows.empty:
        raise HTTPException(status_code=404, detail=f"No model features are available for {normalized}")

    feature_columns = artifact["feature_columns"]
    usable_rows = ticker_rows.dropna(subset=feature_columns)
    if usable_rows.empty:
        raise HTTPException(status_code=422, detail=f"Model features are incomplete for {normalized}")

    latest = usable_rows.sort_values("date").iloc[-1]
    model_input = latest[feature_columns].to_frame().T.astype(float)
    predicted_return = float(artifact["model"].predict(model_input)[0])
    thresholds = artifact["label_thresholds"]
    label = _return_to_label(predicted_return, thresholds)
    validation_mae = artifact.get("metrics_before_refit", {}).get("validation", {}).get("mae", 0.08)
    confidence = _prediction_confidence(predicted_return, thresholds, validation_mae)
    top_features = [item["feature"] for item in artifact.get("top_features", [])[:5]]

    return ClassificationResponse(
        ticker=normalized,
        label=label,
        confidence=confidence,
        model_version=artifact["model_version"],
        top_features=top_features,
        predicted_return_4w=predicted_return,
        as_of_date=latest["date"].date().isoformat(),
        classified_at=utc_now(),
    )
