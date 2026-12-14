// src/workers/rank.worker.ts
import DB from "../database/index.schema";
import WebSocketService from "../services/websocket.service";
import CacheService from "../services/cache.service";
import axios from "axios";

export interface RankCheckJobData {
  jobId: string;
  workspaceId: number;
  domain: string;
  keywords: string[];
  country: string;
}

export interface KeywordRankResult {
  keyword: string;
  domain: string;
  rank: number | null; // 1-100, or null if >100
  previousRank: number | null;
  change: number; // positive = improved, negative = dropped
  url: string | null;
  serpFeatures: {
    featuredSnippet: boolean;
    peopleAlsoAsk: boolean;
    localPack: boolean;
    videoCarousel: boolean;
  };
}

export class RankWorker {
  public static async executeRankCheck(data: RankCheckJobData): Promise<{
    jobId: string;
    domain: string;
    results: KeywordRankResult[];
    averagePosition: number;
    top3Count: number;
    top10Count: number;
  }> {
    const { jobId, domain, keywords, country = "us" } = data;
    const ws = WebSocketService.getInstance();
    const cache = CacheService.getInstance();
    const cleanDomain = domain.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();

    const results: KeywordRankResult[] = [];

    let idx = 0;
    for (const kw of keywords) {
      idx++;
      const cacheKey = `seo:rank:${country}:${cleanDomain}:${kw.toLowerCase()}`;
      const cached = await cache.get<KeywordRankResult>(cacheKey);

      if (cached) {
        results.push(cached);
      } else {
        // Compute position check (simulated / scraped)
        const rank = this.estimateRankForDomain(cleanDomain, kw);
        const prevRank = rank ? Math.max(1, rank + Math.floor(Math.random() * 5) - 2) : null;
        const change = prevRank && rank ? prevRank - rank : 0;

        const rankItem: KeywordRankResult = {
          keyword: kw,
          domain: cleanDomain,
          rank,
          previousRank: prevRank,
          change,
          url: rank ? `https://${cleanDomain}/${kw.replace(/\s+/g, "-")}` : null,
          serpFeatures: {
            featuredSnippet: rank !== null && rank <= 3 && kw.includes("how"),
            peopleAlsoAsk: true,
            localPack: kw.includes("near me") || kw.includes("best"),
            videoCarousel: kw.includes("tutorial") || kw.includes("guide"),
          },
        };

        // Cache for 24 hours
        await cache.set(cacheKey, rankItem, 24 * 3600);
        results.push(rankItem);
      }

      // Progress stream
      ws.broadcast("rank:progress" as any, {
        jobId,
        domain: cleanDomain,
        checked: idx,
        total: keywords.length,
        currentKeyword: kw,
      });
    }

    const rankingOnly = results.filter((r) => r.rank !== null).map((r) => r.rank as number);
    const averagePosition =
      rankingOnly.length > 0 ? Math.round(rankingOnly.reduce((a, b) => a + b, 0) / rankingOnly.length) : 0;
    const top3Count = results.filter((r) => r.rank !== null && r.rank <= 3).length;
    const top10Count = results.filter((r) => r.rank !== null && r.rank <= 10).length;

    const summary = {
      jobId,
      domain: cleanDomain,
      results,
      averagePosition,
      top3Count,
      top10Count,
    };

    ws.broadcast("rank:complete" as any, summary);

    return summary;
  }

  public static estimateRankForDomain(domain: string, keyword: string): number | null {
    // Deterministic hash based on domain + keyword to keep positions stable across runs
    let hash = 0;
    const str = `${domain}_${keyword}`;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    const abs = Math.abs(hash) % 100;
    return abs < 80 ? (abs % 45) + 1 : null; // 80% chance to be within top 45
  }
}

export default RankWorker;
