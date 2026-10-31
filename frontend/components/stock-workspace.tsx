"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import {
  AnalysisPoint,
  AnalysisReport,
  ReportSource,
  StockProfile,
  StockProfileLookup,
  StockSummary,
  generateReport,
  getStockProfile,
  refreshStockProfile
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

function formatSignedCurrency(value: number) {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatCurrency(value)}`;
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatReportedPercent(value: number) {
  return `${value.toFixed(1)}%`;
}

function formatDate(value: string | null) {
  return value ?? "N/A";
}

type WatchlistStock = StockSummary & {
  status: "loading" | "ready" | "error";
  error?: string;
};

export function StockWorkspace() {
  const [stocks, setStocks] = useState<WatchlistStock[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<StockSummary[]>([]);
  const [selectedTicker, setSelectedTicker] = useState("AAPL");
  const selectedTickerRef = useRef(selectedTicker);
  const inFlightTickersRef = useRef(new Set<string>());
  const [profile, setProfile] = useState<StockProfile | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [tickerInput, setTickerInput] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState("");

  const normalizedTickerInput = tickerInput.trim().toUpperCase();
  const canAddTicker = /^[A-Z.]{1,12}$/.test(normalizedTickerInput);

  useEffect(() => {
    const saved = window.localStorage.getItem("finance-recently-viewed");
    if (!saved) {
      return;
    }

    try {
      const parsed = JSON.parse(saved) as StockSummary[];
      if (Array.isArray(parsed)) {
        setRecentlyViewed(parsed.slice(0, 10));
      }
    } catch {
      window.localStorage.removeItem("finance-recently-viewed");
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem("finance-recently-viewed", JSON.stringify(recentlyViewed));
  }, [recentlyViewed]);

  function selectTicker(ticker: string) {
    selectedTickerRef.current = ticker;
    setSelectedTicker(ticker);
  }

  async function onGenerateReport() {
    setLoadingReport(true);
    setReportError("");
    try {
      setReport(await generateReport(selectedTicker));
    } catch (error) {
      setReportError(error instanceof Error ? error.message : "Could not generate the report.");
    } finally {
      setLoadingReport(false);
    }
  }

  async function loadProfile(ticker: string, addToList = false) {
    const normalizedTicker = ticker.toUpperCase();

    if (addToList) {
      setStocks((current) => upsertPendingStock(current, normalizedTicker));
    }

    if (inFlightTickersRef.current.has(normalizedTicker)) {
      if (selectedTickerRef.current === normalizedTicker) {
        setLoadingProfile(true);
      }
      return null;
    }

    inFlightTickersRef.current.add(normalizedTicker);
    if (selectedTickerRef.current === normalizedTicker) {
      setLoadingProfile(true);
    }
    setProfileError("");
    try {
      const lookup = addToList
        ? await refreshStockProfile(normalizedTicker)
        : await getStockProfile(normalizedTicker);
      const nextProfile = await resolveProfileLookup(normalizedTicker, lookup, addToList);
      return nextProfile;
    } catch (error) {
      const message = error instanceof Error ? error.message : `Could not load ${normalizedTicker}.`;
      if (addToList) {
        setStocks((current) => markStockError(current, normalizedTicker, message));
      }
      if (selectedTickerRef.current === normalizedTicker) {
        setProfile(null);
        setProfileError(message);
      }
      return null;
    } finally {
      inFlightTickersRef.current.delete(normalizedTicker);
      if (selectedTickerRef.current === normalizedTicker) {
        setLoadingProfile(false);
      }
    }
  }

  async function resolveProfileLookup(
    ticker: string,
    lookup: StockProfileLookup,
    addToList: boolean
  ): Promise<StockProfile | null> {
    if (lookup.profile) {
      applyLoadedProfile(ticker, lookup.profile, addToList);
    }

    if (lookup.status === "ready" && lookup.profile) {
      return lookup.profile;
    }

    if (lookup.status === "failed") {
      throw new Error(lookup.error ?? `Could not load ${ticker}.`);
    }

    const completed = await pollProfile(ticker);
    if (completed.profile) {
      applyLoadedProfile(ticker, completed.profile, addToList);
      return completed.profile;
    }

    if (completed.status === "failed") {
      throw new Error(completed.error ?? `Could not load ${ticker}.`);
    }

    throw new Error(`Market data for ${ticker} is still processing.`);
  }

  function applyLoadedProfile(ticker: string, nextProfile: StockProfile, addToList: boolean) {
    if (selectedTickerRef.current === ticker) {
      setProfile(nextProfile);
    }
    setRecentlyViewed((current) => upsertRecentStock(current, nextProfile));
    if (addToList) {
      setStocks((current) => upsertStock(current, nextProfile));
    }
  }

  function openTicker(ticker: string) {
    const normalizedTicker = ticker.toUpperCase();
    selectTicker(normalizedTicker);
    setReport(null);
    setReportError("");
    loadProfile(normalizedTicker);
  }

  async function onAddStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAddTicker) {
      return;
    }

    const ticker = normalizedTickerInput;
    selectTicker(ticker);
    setReport(null);
    setReportError("");
    setProfile(null);
    setProfileError("");
    setTickerInput("");
    void loadProfile(ticker, true);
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
                    disabled={!canAddTicker}
                    className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Add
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
            <Metric label="Watchlist" value={String(stocks.length)} />
            <Metric label="Model" value={profile?.modelVersion ?? "Not loaded"} />
            <Metric label="Reports" value={report ? "1" : "0"} />
          </div>
        </header>

        <section className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <aside className="space-y-4">
            <div className="rounded-lg border border-zinc-200 bg-panel p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">Recently viewed</h2>
                <span className="text-xs text-zinc-500">Top 10</span>
              </div>
              <div className="mt-4 overflow-hidden rounded-md border border-zinc-200">
                {recentlyViewed.map((stock) => (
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
                {recentlyViewed.length === 0 ? (
                  <div className="bg-white px-3 py-3 text-sm text-zinc-500">
                    Open a ticker profile to build recent history.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-panel p-4">
              <h2 className="text-sm font-semibold text-ink">Watchlist</h2>
              <div className="mt-3 overflow-hidden rounded-md border border-zinc-200">
                {stocks.map((stock) => (
                  <button
                    key={stock.ticker}
                    onClick={() => openTicker(stock.ticker)}
                    className="flex w-full items-center justify-between border-b border-zinc-100 bg-white px-3 py-2 text-left text-sm last:border-b-0 hover:bg-zinc-50"
                  >
                    <span>
                      <span className="block font-medium text-ink">{stock.ticker}</span>
                      <span className="block truncate text-xs text-zinc-500">{stock.name}</span>
                    </span>
                    <span className={getStatusClassName(stock.status)}>
                      {stock.status === "loading" ? "FETCHING" : stock.status === "error" ? "ERROR" : stock.classification}
                    </span>
                  </button>
                ))}
                {stocks.length === 0 ? (
                  <div className="bg-white px-3 py-3 text-sm text-zinc-500">
                    Add a ticker to save it to your watchlist.
                  </div>
                ) : null}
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
                      <p className={profile.changePercent >= 0 ? "mt-1 text-sm text-emerald-700" : "mt-1 text-sm text-red-700"}>
                        {formatSignedCurrency(profile.changeAmount ?? 0)} ({profile.changePercent.toFixed(2)}%)
                      </p>
                    </div>
                    <button
                      onClick={onGenerateReport}
                      disabled={loadingReport}
                      className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loadingReport ? "Generating..." : "Generate AI report"}
                    </button>
                  </div>

                  <div className="mt-6 space-y-6">
                    <ProfileSection title="Quote data">
                      <Metric label="Trading day" value={formatDate(profile.priceDate ?? null)} />
                      <Metric label="Open" value={formatCurrency(profile.openPrice ?? 0)} />
                      <Metric label="High" value={formatCurrency(profile.highPrice ?? 0)} />
                      <Metric label="Low" value={formatCurrency(profile.lowPrice ?? 0)} />
                      <Metric label="Latest price" value={formatCurrency(profile.price)} />
                      <Metric label="Previous close" value={formatCurrency(profile.previousClose ?? 0)} />
                      <Metric label="Change" value={formatSignedCurrency(profile.changeAmount ?? 0)} />
                      <Metric label="Change %" value={`${profile.changePercent.toFixed(2)}%`} />
                      <Metric label="Volume" value={formatLargeNumber(profile.volume ?? 0)} />
                    </ProfileSection>

                    <ProfileSection title="Company overview">
                      <Metric label="Market cap" value={formatLargeNumber(profile.marketCap)} />
                      <Metric label="EBITDA" value={formatLargeNumber(profile.ebitda)} />
                      <Metric label="P/E ratio" value={profile.peRatio.toFixed(1)} />
                      <Metric label="PEG ratio" value={profile.pegRatio.toFixed(2)} />
                      <Metric label="Book value" value={profile.bookValue.toFixed(2)} />
                      <Metric label="Revenue growth" value={formatPercent(profile.revenueGrowth)} />
                      <Metric label="Gross margin" value={formatPercent(profile.grossMargin)} />
                      <Metric label="Revenue TTM" value={formatLargeNumber(profile.revenue)} />
                      <Metric label="Gross profit TTM" value={formatLargeNumber(profile.grossProfit)} />
                      <Metric label="EPS" value={profile.eps.toFixed(2)} />
                      <Metric label="Diluted EPS" value={profile.dilutedEpsTtm.toFixed(2)} />
                      <Metric label="Revenue / share" value={profile.revenuePerShareTtm.toFixed(2)} />
                      <Metric label="Dividend / share" value={profile.dividendPerShare.toFixed(2)} />
                      <Metric label="Dividend yield" value={formatPercent(profile.dividendYield)} />
                      <Metric label="Beta" value={profile.beta.toFixed(2)} />
                      <Metric label="Profit margin" value={formatPercent(profile.profitMargin)} />
                      <Metric label="Operating margin" value={formatPercent(profile.operatingMargin)} />
                      <Metric label="ROE" value={formatPercent(profile.returnOnEquity)} />
                      <Metric label="ROA" value={formatPercent(profile.returnOnAssets)} />
                      <Metric label="EPS growth" value={formatPercent(profile.quarterlyEarningsGrowth)} />
                      <Metric label="Target price" value={formatCurrency(profile.analystTargetPrice)} />
                      <Metric label="Strong buy" value={String(profile.analystRatingStrongBuy)} />
                      <Metric label="Buy" value={String(profile.analystRatingBuy)} />
                      <Metric label="Hold" value={String(profile.analystRatingHold)} />
                      <Metric label="Sell" value={String(profile.analystRatingSell)} />
                      <Metric label="Strong sell" value={String(profile.analystRatingStrongSell)} />
                      <Metric label="Trailing P/E" value={profile.trailingPe.toFixed(2)} />
                      <Metric label="Forward P/E" value={profile.forwardPe.toFixed(2)} />
                      <Metric label="P/S TTM" value={profile.priceToSalesRatioTtm.toFixed(2)} />
                      <Metric label="P/B" value={profile.priceToBookRatio.toFixed(2)} />
                      <Metric label="EV / revenue" value={profile.evToRevenue.toFixed(2)} />
                      <Metric label="EV / EBITDA" value={profile.evToEbitda.toFixed(2)} />
                      <Metric label="52W high" value={formatCurrency(profile.week52High)} />
                      <Metric label="52W low" value={formatCurrency(profile.week52Low)} />
                      <Metric label="50D avg" value={formatCurrency(profile.movingAverage50Day)} />
                      <Metric label="200D avg" value={formatCurrency(profile.movingAverage200Day)} />
                      <Metric label="Shares out" value={formatLargeNumber(profile.sharesOutstanding)} />
                      <Metric label="Share float" value={formatLargeNumber(profile.sharesFloat)} />
                      <Metric label="Insiders" value={formatReportedPercent(profile.percentInsiders)} />
                      <Metric label="Institutions" value={formatReportedPercent(profile.percentInstitutions)} />
                      <Metric label="Dividend date" value={formatDate(profile.dividendDate)} />
                      <Metric label="Ex-dividend" value={formatDate(profile.exDividendDate)} />
                    </ProfileSection>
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
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <Metric
                        label="Predicted 4W return"
                        value={profile.predictedReturn4w === null ? "Unavailable" : formatPercent(profile.predictedReturn4w)}
                      />
                      <Metric label="Features as of" value={formatDate(profile.classificationAsOf)} />
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {profile.topFeatures.map((feature) => (
                        <span key={feature} className="rounded bg-zinc-100 px-2 py-1 text-xs text-zinc-700">
                          {feature}
                        </span>
                      ))}
                      {profile.topFeatures.length === 0 ? (
                        <span className="text-xs text-zinc-500">ML service or ticker features unavailable.</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-panel p-5">
                    <h3 className="text-base font-semibold">Investment suggestion</h3>
                    {report ? (
                      <div className="mt-4 space-y-4 text-sm text-zinc-700">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-3xl font-semibold text-ink">{report.recommendation}</span>
                          <span className="rounded bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-700">
                            {(report.confidence * 100).toFixed(0)}% confidence
                          </span>
                        </div>
                        <div>
                          <span>{report.summary}</span>
                          <SourceLinks sourceIds={report.summarySourceIds} sources={report.sources} />
                        </div>
                        <ReportList title="Rationale" items={report.rationale} sources={report.sources} />
                        <ReportList title="Risks" items={report.risks} sources={report.sources} />
                        <ReportList title="Catalysts" items={report.catalysts} sources={report.sources} />
                        <p className="text-xs text-zinc-500">{report.disclaimer}</p>
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-zinc-500">
                        Generate a suggestion from quote data and company overview for {profile.ticker}.
                      </p>
                    )}
                  </div>
                </div>

                {loadingReport ? <NewsEvidenceSkeleton /> : null}
                {reportError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                    {reportError}
                  </div>
                ) : null}
                {report && !loadingReport ? <LatestCompanyNews report={report} /> : null}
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

function toStockSummary(stock: StockProfile): StockSummary {
  return {
    ticker: stock.ticker,
    name: stock.name,
    exchange: stock.exchange,
    sector: stock.sector,
    price: stock.price,
    changePercent: stock.changePercent,
    classification: stock.classification
  };
}

function upsertStock(stocks: WatchlistStock[], stock: StockProfile): WatchlistStock[] {
  const summary: WatchlistStock = {
    ...toStockSummary(stock),
    status: "ready"
  };

  const existingIndex = stocks.findIndex((item) => item.ticker === summary.ticker);
  if (existingIndex === -1) {
    return [summary, ...stocks];
  }

  return stocks.map((item, index) => (index === existingIndex ? summary : item));
}

function upsertPendingStock(stocks: WatchlistStock[], ticker: string): WatchlistStock[] {
  const pendingStock: WatchlistStock = {
    ticker,
    name: "Fetching profile...",
    exchange: "",
    sector: "",
    price: 0,
    changePercent: 0,
    classification: "WATCH",
    status: "loading"
  };

  const existingIndex = stocks.findIndex((item) => item.ticker === ticker);
  if (existingIndex === -1) {
    return [pendingStock, ...stocks];
  }

  return stocks.map((item, index) => (
    index === existingIndex ? { ...item, status: "loading", error: undefined } : item
  ));
}

function markStockError(stocks: WatchlistStock[], ticker: string, error: string): WatchlistStock[] {
  return stocks.map((stock) => (
    stock.ticker === ticker
      ? {
          ...stock,
          name: stock.name === "Fetching profile..." ? "Profile unavailable" : stock.name,
          status: "error",
          error
        }
      : stock
  ));
}

function upsertRecentStock(stocks: StockSummary[], stock: StockProfile): StockSummary[] {
  const summary = toStockSummary(stock);
  return [summary, ...stocks.filter((item) => item.ticker !== summary.ticker)].slice(0, 10);
}

async function pollProfile(ticker: string): Promise<StockProfileLookup> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await delay(1500);
    const lookup = await getStockProfile(ticker);
    if (lookup.status === "ready" || lookup.status === "failed") {
      return lookup;
    }
  }

  return {
    ticker,
    status: "refreshing"
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function getStatusClassName(status: WatchlistStock["status"]) {
  if (status === "loading") {
    return "rounded bg-sky-50 px-2 py-1 text-xs text-sky-800";
  }

  if (status === "error") {
    return "rounded bg-red-50 px-2 py-1 text-xs text-red-800";
  }

  return "rounded bg-zinc-100 px-2 py-1 text-xs";
}

function ProfileSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <div className="grid gap-3 md:grid-cols-4">{children}</div>
    </section>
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

function ReportList({
  title,
  items,
  sources
}: {
  title: string;
  items: AnalysisPoint[];
  sources: ReportSource[];
}) {
  return (
    <div>
      <p className="font-semibold text-ink">{title}</p>
      <ul className="mt-1 list-inside list-disc space-y-1">
        {items.map((item) => (
          <li key={item.text}>
            {item.text}
            <SourceLinks sourceIds={item.sourceIds} sources={sources} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SourceLinks({ sourceIds, sources }: { sourceIds: string[]; sources: ReportSource[] }) {
  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const linkedSources = sourceIds
    .map((sourceId) => sourceMap.get(sourceId))
    .filter((source): source is ReportSource => Boolean(source));

  if (linkedSources.length === 0) {
    return null;
  }

  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {linkedSources.map((source) => (
        <a
          key={source.id}
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          title={source.title}
          className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 hover:bg-sky-100"
        >
          {source.id}
        </a>
      ))}
    </span>
  );
}

function LatestCompanyNews({ report }: { report: AnalysisReport }) {
  const sourceMap = new Map(report.sources.map((source) => [source.id, source]));

  return (
    <section className="rounded-lg border border-zinc-200 bg-panel p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-ink">Latest company news</h3>
          <p className="mt-1 text-xs text-zinc-500">Web evidence used to support the investment suggestion.</p>
        </div>
        <NewsStatusBadge report={report} />
      </div>

      {report.newsStatus === "unavailable" ? (
        <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Current web news was unavailable. This recommendation uses the cached stock profile only.
        </div>
      ) : report.news.length === 0 ? (
        <div className="mt-4 rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-500">
          No material company news was found in the recent search window.
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {report.news.map((item) => {
            const itemSources = item.sourceIds
              .map((sourceId) => sourceMap.get(sourceId))
              .filter((source): source is ReportSource => Boolean(source));
            return (
              <article key={item.id} className="rounded-md border border-zinc-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="font-semibold leading-snug text-ink">{item.headline}</h4>
                  <span className={getImpactClassName(item.impact)}>{item.impact}</span>
                </div>
                <p className="mt-3 text-sm leading-6 text-zinc-700">{item.summary}</p>
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500">
                  <span>Published: {formatNewsDate(item.publishedAt)}</span>
                  {item.eventDate && item.eventDate !== item.publishedAt ? (
                    <span>Event: {formatNewsDate(item.eventDate)}</span>
                  ) : null}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {itemSources.map((source) => (
                    <a
                      key={source.id}
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded border border-zinc-200 px-2 py-1 text-xs font-medium text-sky-800 hover:bg-sky-50"
                    >
                      {source.publisher} ↗
                    </a>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {report.sources.length > 0 ? (
        <details className="mt-5 border-t border-zinc-200 pt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">
            All web sources ({report.sources.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {report.sources.map((source) => (
              <li key={source.id}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-800 hover:underline"
                >
                  {source.id}: {source.title}
                </a>
                <span className="ml-2 text-xs text-zinc-500">{source.publisher}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function NewsStatusBadge({ report }: { report: AnalysisReport }) {
  const label = report.newsStatus === "cached" ? "Cached news" : report.newsStatus === "fresh" ? "Fresh search" : "News unavailable";
  const className = report.newsStatus === "unavailable"
    ? "bg-amber-50 text-amber-900"
    : report.newsStatus === "cached"
      ? "bg-zinc-100 text-zinc-700"
      : "bg-emerald-50 text-emerald-800";
  return (
    <span className={`w-fit rounded px-2 py-1 text-xs font-semibold ${className}`}>
      {label}{report.newsAsOf ? ` · ${formatNewsDate(report.newsAsOf)}` : ""}
    </span>
  );
}

function NewsEvidenceSkeleton() {
  return (
    <section className="rounded-lg border border-zinc-200 bg-panel p-5" aria-label="Searching current company news">
      <div className="h-5 w-44 animate-pulse rounded bg-zinc-200" />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {[0, 1].map((item) => (
          <div key={item} className="rounded-md border border-zinc-200 bg-white p-4">
            <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-200" />
            <div className="mt-4 h-3 w-full animate-pulse rounded bg-zinc-100" />
            <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-zinc-100" />
          </div>
        ))}
      </div>
    </section>
  );
}

function formatNewsDate(value: string | null): string {
  if (!value) return "Not reported";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(date);
}

function getImpactClassName(impact: AnalysisReport["news"][number]["impact"]): string {
  const base = "shrink-0 rounded px-2 py-1 text-[10px] font-semibold uppercase";
  if (impact === "positive") return `${base} bg-emerald-50 text-emerald-800`;
  if (impact === "negative") return `${base} bg-red-50 text-red-800`;
  if (impact === "mixed") return `${base} bg-amber-50 text-amber-800`;
  return `${base} bg-zinc-100 text-zinc-700`;
}
