import puppeteer from "puppeteer";
import { TrendRow } from "./types.js";
import { config } from "dotenv";

// Load environment variables
config();

function parseNumber(value: string): number {
  // Remove commas and non-digit characters; treat empty or '--' as 0
  const cleaned = value.replace(/[^\d]/g, "");
  return cleaned.length > 0 ? parseInt(cleaned, 10) : 0;
}

async function scrapeAndSortTrends(): Promise<TrendRow[]> {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();

    // Block images/styles to speed up
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const type = req.resourceType();
      if (type === "stylesheet" || type === "image" || type === "font") {
        req.abort();
      } else {
        req.continue();
      }
    });

    const trendsUrl =
      process.env.TRENDS_URL || "https://www.get-the-trends-bro.com/";

    await page.goto(trendsUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    await page.waitForSelector("#weekly_main_body tr", { timeout: 15000 });

    // Extract raw rows (unsorted)
    const rows: TrendRow[] = await page.evaluate(() => {
      const elements = Array.from(
        document.querySelectorAll<HTMLTableRowElement>("#weekly_main_body tr")
      );
      const results: TrendRow[] = [];
      for (const row of elements) {
        const cells = Array.from(
          row.querySelectorAll<HTMLTableCellElement>("td")
        ).map((cell) => cell.textContent?.trim() || "");
        // Try to handle both known formats (with/without indexChange/resultChange)
        if (cells.length >= 8) {
          results.push({
            index: cells[0],
            keyword: cells[2],
            url: cells[3],
            avgMonthlySearches: cells[4],
            result: cells[5],
            category: cells[7] || "general",
            timestamp: new Date().toISOString(),
          });
        } else if (cells.length >= 6) {
          results.push({
            index: cells[0],
            keyword: cells[1],
            url: cells[2],
            avgMonthlySearches: cells[3],
            result: cells[4],
            category: cells[5] || "general",
            timestamp: new Date().toISOString(),
          });
        }
      }
      return results;
    });

    // Deduplicate by keyword (keep lowest index)
    const unique = rows.reduce<TrendRow[]>((acc, current) => {
      const existing = acc.find(
        (item) => item.keyword.toLowerCase() === current.keyword.toLowerCase()
      );
      if (!existing) {
        acc.push(current);
      } else {
        const curIdx = parseInt(current.index, 10);
        const existIdx = parseInt(existing.index, 10);
        if (!isNaN(curIdx) && !isNaN(existIdx) && curIdx < existIdx) {
          // Replace with better-ranked entry
          const idx = acc.indexOf(existing);
          acc[idx] = current;
        }
      }
      return acc;
    }, []);

    // Sort by numeric avgMonthlySearches descending
    unique.sort((a, b) => {
      const aVol = parseNumber(a.avgMonthlySearches);
      const bVol = parseNumber(b.avgMonthlySearches);
      return bVol - aVol;
    });

    return unique;
  } catch (error) {
    console.error("scrapeAndSortTrends failed:", error);
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

// Simple delay
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Retry wrapper
export async function scrapeTrendsWithRetry(
  maxRetries: number = 3
): Promise<TrendRow[]> {
  let lastErr: any = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const trends = await scrapeAndSortTrends();
      if (trends.length > 0) {
        return trends;
      } else {
      }
    } catch (e) {
      lastErr = e;
    }
    if (attempt < maxRetries) {
      // Wait a bit before retrying
      await sleep(20000 + Math.random() * 5000);
    }
  }
  console.error("All scraping attempts failed.", lastErr);
  return [];
}

async function main() {
  const trends = await scrapeTrendsWithRetry();
  console.log("Them trends tho:", trends);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
