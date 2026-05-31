"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  AnalysisReport,
  StockProfile,
  StockSummary,
  generateReport,
  getStockProfile
} from "../lib/api";

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  }).format(value);
}

function formatLargeNumber(value: number) {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(value);
}

export function StockWorkspace() {
  const [stocks, setStocks] = useState<StockSummary[]>([]);
  const [selectedTicker, setSelectedTicker] = useState("AAPL");
  const [profile, setProfile] = useState<StockProfile | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [tickerInput, setTickerInput] = useState("");
  const [addingTicker, setAddingTicker] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [loadingReport, setLoadingReport] = useState(false);

  const watchlist = useMemo(() => stocks.slice(0, 3), [stocks]);
  const normalizedTickerInput = tickerInput.trim().toUpperCase();
  const canAddTicker = /^[A-Z.]{1,12}$/.test(normalizedTickerInput);

  async function onGenerateReport() {
    setLoadingReport(true);
    try {
      setReport(await generateReport(selectedTicker));
    } finally {
      setLoadingReport(false);
    }
  }

  async function loadProfile(ticker: string, addToList = false) {
    const normalizedTicker = ticker.toUpperCase();
    setSelectedTicker(normalizedTicker);
    setLoadingProfile(true);
    setProfileError("");
    try {
      const nextProfile = await getStockProfile(normalizedTicker);
      setProfile(nextProfile);
      if (addToList) {
        setStocks((current) => upsertStock(current, nextProfile));
      }
      return nextProfile;
    } catch (error) {
      setProfile(null);
      const message = error instanceof Error ? error.message : `Could not load ${normalizedTicker}.`;
      setProfileError(message);
      return null;
    } finally {
      setLoadingProfile(false);
    }
  }

  function openTicker(ticker: string) {
    const normalizedTicker = ticker.toUpperCase();
    setReport(null);
    loadProfile(normalizedTicker);
  }

  async function onAddStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAddTicker || addingTicker) {
      return;
    }

    setAddingTicker(true);
    setReport(null);
    const nextProfile = await loadProfile(normalizedTickerInput, true);
    setAddingTicker(false);

    if (nextProfile) {
      setTickerInput("");
      setAddFormOpen(false);
    }
  }

  return (
    <main className="min-h-screen px-5 py-6 md:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-3">
            <p className="text-sm font-medium text-accent">AI Finance Intelligence</p>
            <h1 className="text-3xl font-semibold tracking-normal text-ink">Stock research workspace</h1>
            <div>
              {addFormOpen ? (
                <form onSubmit={onAddStock} className="flex w-full max-w-sm gap-2 sm:w-auto">
                  <input
                    autoFocus
                    value={tickerInput}
                    onChange={(event) => setTickerInput(event.target.value)}
                    placeholder="Ticker"
                    className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm uppercase outline-none ring-accent/20 focus:ring-4 sm:w-36"
                  />
                  <button
                    type="submit"
                    disabled={!canAddTicker || addingTicker || loadingProfile}
                    className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {addingTicker ? "Adding..." : "Add"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddFormOpen(false)}
                    className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-700"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddFormOpen(true)}
                  className="w-fit rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white"
                >
                  Add stock
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-right text-sm">
            <Metric label="Tracked" value={String(watchlist.length)} />
            <Metric label="Model" value="baseline-v0" />
            <Metric label="Reports" value={report ? "1" : "0"} />
          </div>
        </header>

        <section className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <aside className="space-y-4">
            <div className="rounded-lg border border-zinc-200 bg-panel p-4">
              <h2 className="text-sm font-semibold text-ink">Tracked stocks</h2>
              <div className="mt-4 overflow-hidden rounded-md border border-zinc-200">
                {stocks.map((stock) => (
                  <button
                    key={stock.ticker}
                    onClick={() => openTicker(stock.ticker)}
                    className="flex w-full items-center justify-between border-b border-zinc-100 bg-white px-3 py-3 text-left text-sm last:border-b-0 hover:bg-zinc-50"
                  >
                    <span>
                      <span className="block font-semibold text-ink">{stock.ticker}</span>
                      <span className="block text-xs text-zinc-500">{stock.name}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium">{formatCurrency(stock.price)}</span>
                      <span className={stock.changePercent >= 0 ? "text-emerald-700" : "text-red-700"}>
                        {stock.changePercent.toFixed(2)}%
                      </span>
                    </span>
                  </button>
                ))}
                {stocks.length === 0 ? (
                  <div className="bg-white px-3 py-3 text-sm text-zinc-500">
                    Add a ticker to start tracking stocks.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-panel p-4">
              <h2 className="text-sm font-semibold text-ink">Watchlist</h2>
              <div className="mt-3 space-y-2">
                {watchlist.map((stock) => (
                  <div key={stock.ticker} className="flex items-center justify-between text-sm">
                    <span className="font-medium">{stock.ticker}</span>
                    <span className="rounded bg-zinc-100 px-2 py-1 text-xs">{stock.classification}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <section className="space-y-5">
            {loadingProfile ? (
              <div className="rounded-lg border border-zinc-200 bg-panel p-5 text-sm text-zinc-500">
                Loading {selectedTicker.toUpperCase()}...
              </div>
            ) : profile ? (
              <>
                <div className="rounded-lg border border-zinc-200 bg-panel p-5">
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div>
                      <p className="text-sm text-zinc-500">{profile.exchange} / {profile.sector}</p>
                      <h2 className="mt-1 text-2xl font-semibold">{profile.ticker} · {profile.name}</h2>
                      <p className="mt-2 text-3xl font-semibold">{formatCurrency(profile.price)}</p>
                    </div>
                    <button
                      onClick={onGenerateReport}
                      disabled={loadingReport}
                      className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loadingReport ? "Generating..." : "Generate AI report"}
                    </button>
                  </div>

                  <div className="mt-6 grid gap-3 md:grid-cols-4">
                    <Metric label="Market cap" value={formatLargeNumber(profile.marketCap)} />
                    <Metric label="P/E ratio" value={profile.peRatio.toFixed(1)} />
                    <Metric label="Revenue growth" value={`${(profile.revenueGrowth * 100).toFixed(1)}%`} />
                    <Metric label="Gross margin" value={`${(profile.grossMargin * 100).toFixed(1)}%`} />
                  </div>
                </div>

                <div className="grid gap-5 xl:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200 bg-panel p-5">
                    <h3 className="text-base font-semibold">ML classification</h3>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-4xl font-semibold">{profile.classification}</span>
                      <span className="rounded bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                        {(profile.confidence * 100).toFixed(0)}% confidence
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {profile.topFeatures.map((feature) => (
                        <span key={feature} className="rounded bg-zinc-100 px-2 py-1 text-xs text-zinc-700">
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-panel p-5">
                    <h3 className="text-base font-semibold">AI report</h3>
                    {report ? (
                      <div className="mt-4 space-y-4 text-sm text-zinc-700">
                        <p>{report.summary}</p>
                        <ReportList title="Risks" items={report.risks} />
                        <ReportList title="Catalysts" items={report.catalysts} />
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-zinc-500">
                        Generate a report to create a structured research summary for {profile.ticker}.
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-zinc-200 bg-panel p-5 text-sm text-zinc-500">
                {profileError || "Select a stock to load its profile."}
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}

function upsertStock(stocks: StockSummary[], stock: StockProfile): StockSummary[] {
  const summary: StockSummary = {
    ticker: stock.ticker,
    name: stock.name,
    exchange: stock.exchange,
    sector: stock.sector,
    price: stock.price,
    changePercent: stock.changePercent,
    classification: stock.classification
  };

  const existingIndex = stocks.findIndex((item) => item.ticker === summary.ticker);
  if (existingIndex === -1) {
    return [summary, ...stocks];
  }

  return stocks.map((item, index) => (index === existingIndex ? summary : item));
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-3 py-2">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-base font-semibold text-ink">{value}</p>
    </div>
  );
}

function ReportList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="font-semibold text-ink">{title}</p>
      <ul className="mt-1 list-inside list-disc space-y-1">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
