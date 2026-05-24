import { Body, Controller, Post } from "@nestjs/common";

@Controller("reports")
export class ReportsController {
  @Post("generate")
  async generate(@Body("ticker") ticker = "AAPL") {
    const normalizedTicker = ticker.toUpperCase();
    const mlServiceUrl = process.env.ML_SERVICE_URL ?? "http://localhost:8000";

    try {
      const response = await fetch(`${mlServiceUrl}/reports/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker: normalizedTicker })
      });

      if (response.ok) {
        return response.json();
      }
    } catch {
      // Local development can run the API before the ML service is up.
    }

    return {
      id: `report-${normalizedTicker.toLowerCase()}-${Date.now()}`,
      ticker: normalizedTicker,
      summary: `${normalizedTicker} has stable fundamentals in the current mock data set. Replace this fallback with the FastAPI report pipeline when the ML service is running.`,
      risks: ["Market volatility", "Model input data is currently mocked"],
      catalysts: ["Fresh financial data ingestion", "Improved ML feature set"],
      generatedAt: new Date().toISOString()
    };
  }
}
