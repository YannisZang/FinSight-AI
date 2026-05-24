import { Controller, Post } from "@nestjs/common";

@Controller("portfolio")
export class PortfolioController {
  @Post("upload")
  upload() {
    return {
      status: "queued",
      message: "Portfolio upload processing is stubbed for the MVP scaffold.",
      jobName: "process_portfolio_upload"
    };
  }
}
