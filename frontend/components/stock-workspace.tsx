"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AnalysisReport,
  StockProfile,
  StockSummary,
  generateReport,
  getStockProfile,
  searchStocks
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
  const [query, setQuery] = useState("");
  const [stocks, setStocks] = useState<StockSummary[]>([]);
  const [selectedTicker, setSelectedTicker] = useState("AAPL");
  const [profile, setProfile] = useState<StockProfile | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  useEffect(() => {
    searchStocks(query).then(setStocks).catch(() => setStocks([]));
  }, [query]);

  useEffect(() => {
    getStockProfile(selectedTicker).then(setProfile).catch(() => setProfile(null));
  }, [selectedTicker]);

  const watchlist = useMemo(() => stocks.slice(0, 3), [stocks]);

  async function onGenerateReport() {
    setLoadingReport(true);
    try {
      setReport(await generateReport(selectedTicker));
    } finally {
      setLoadingReport(false);
    }
  }

  return (
    <main className="min-h-screen px-5 py-6 md:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col gap-3 border-b border-zinc-200 pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-medium text-accent">AI Finance Intelligence</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-normal text-ink">
              Stock research workspace
            </h1>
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
              <label className="text-sm font-medium text-zinc-700" htmlFor="stock-search">
                Stock search
              </label>
              <input
                id="stock-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search ticker or company"
                className="mt-2 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none ring-accent/20 focus:ring-4"
              />
              <div className="mt-4 overflow-hidden rounded-md border border-zinc-200">
                {stocks.map((stock) => (
                  <button
                    key={stock.ticker}
                    onClick={() => {
                      setSelectedTicker(stock.ticker);
                      setReport(null);
                    }}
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
            {profile ? (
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
                Select a stock to load its profile.
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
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
