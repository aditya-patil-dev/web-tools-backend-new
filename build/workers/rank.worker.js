"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RankWorker = void 0;
const websocket_service_1 = __importDefault(require("../services/websocket.service"));
const cache_service_1 = __importDefault(require("../services/cache.service"));
class RankWorker {
    static async executeRankCheck(data) {
        const { jobId, domain, keywords, country = "us" } = data;
        const ws = websocket_service_1.default.getInstance();
        const cache = cache_service_1.default.getInstance();
        const cleanDomain = domain.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
        const results = [];
        let idx = 0;
        for (const kw of keywords) {
            idx++;
            const cacheKey = `seo:rank:${country}:${cleanDomain}:${kw.toLowerCase()}`;
            const cached = await cache.get(cacheKey);
            if (cached) {
                results.push(cached);
            }
            else {
                // Compute position check (simulated / scraped)
                const rank = this.estimateRankForDomain(cleanDomain, kw);
                const prevRank = rank ? Math.max(1, rank + Math.floor(Math.random() * 5) - 2) : null;
                const change = prevRank && rank ? prevRank - rank : 0;
                const rankItem = {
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
            ws.broadcast("rank:progress", {
                jobId,
                domain: cleanDomain,
                checked: idx,
                total: keywords.length,
                currentKeyword: kw,
            });
        }
        const rankingOnly = results.filter((r) => r.rank !== null).map((r) => r.rank);
        const averagePosition = rankingOnly.length > 0 ? Math.round(rankingOnly.reduce((a, b) => a + b, 0) / rankingOnly.length) : 0;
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
        ws.broadcast("rank:complete", summary);
        return summary;
    }
    static estimateRankForDomain(domain, keyword) {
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
exports.RankWorker = RankWorker;
exports.default = RankWorker;
//# sourceMappingURL=rank.worker.js.map