// src/services/cache.service.ts
import DB from "../database/index.schema";
import { getRedisClient, isRedisAvailable } from "../config/redis.config";
import { KeywordMetricsItem } from "./seo-metrics/seo-metrics.interface";

interface MemoryCacheEntry {
  value: any;
  expiresAt: number;
}

class CacheService {
  private static instance: CacheService | null = null;
  private memoryCache = new Map<string, MemoryCacheEntry>();

  private constructor() {
    // Periodically prune expired entries from in-memory cache every 5 minutes
    setInterval(() => this.pruneMemoryCache(), 5 * 60 * 1000);
  }

  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  private pruneMemoryCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.memoryCache.entries()) {
      if (entry.expiresAt <= now) {
        this.memoryCache.delete(key);
      }
    }
  }

  /**
   * General-purpose Get from Cache (Redis -> Memory Fallback)
   */
  public async get<T>(key: string): Promise<T | null> {
    const redis = getRedisClient();

    if (isRedisAvailable() && redis) {
      try {
        const val = await redis.get(key);
        if (val) return JSON.parse(val) as T;
      } catch {
        // Fallback to memory on Redis error
      }
    }

    const mem = this.memoryCache.get(key);
    if (mem) {
      if (mem.expiresAt > Date.now()) {
        return mem.value as T;
      }
      this.memoryCache.delete(key);
    }

    return null;
  }

  /**
   * General-purpose Set in Cache
   */
  public async set(key: string, value: any, ttlSeconds: number = 86400): Promise<void> {
    const redis = getRedisClient();

    if (isRedisAvailable() && redis) {
      try {
        await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
      } catch {
        // fallback
      }
    }

    this.memoryCache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  /**
   * Delete from Cache
   */
  public async del(key: string): Promise<void> {
    const redis = getRedisClient();
    if (isRedisAvailable() && redis) {
      try {
        await redis.del(key);
      } catch {
        // fallback
      }
    }
    this.memoryCache.delete(key);
  }

  /**
   * Two-Tier Keyword Metrics Resolver:
   * 1. Checks Redis / Memory Cache
   * 2. Checks PostgreSQL `seo_keyword_cache`
   * Returns cached items and list of keywords that still need an external API call.
   */
  public async getCachedKeywordMetrics(
    keywords: string[],
    country: string = "us"
  ): Promise<{
    cached: Map<string, KeywordMetricsItem>;
    missing: string[];
  }> {
    const cachedMap = new Map<string, KeywordMetricsItem>();
    const missing: string[] = [];
    const normalizedCountry = country.toLowerCase().trim();

    const needDbLookup: string[] = [];

    // Step 1: Check Fast L1 Cache (Redis/Memory)
    for (const kw of keywords) {
      const normalizedKw = kw.toLowerCase().trim();
      const cacheKey = `seo:kw:${normalizedCountry}:${normalizedKw}`;
      const memoryResult = await this.get<KeywordMetricsItem>(cacheKey);

      if (memoryResult) {
        cachedMap.set(normalizedKw, memoryResult);
      } else {
        needDbLookup.push(normalizedKw);
      }
    }

    if (needDbLookup.length === 0) {
      return { cached: cachedMap, missing: [] };
    }

    // Step 2: Check Persistent L2 Cache (Neon PostgreSQL)
    try {
      const dbRows = await DB("seo_keyword_cache")
        .whereIn("keyword", needDbLookup)
        .andWhere({ country: normalizedCountry })
        .andWhere("expires_at", ">", DB.fn.now());

      const foundKeywords = new Set<string>();

      for (const row of dbRows) {
        const item: KeywordMetricsItem = {
          keyword: row.keyword,
          search_volume: row.search_volume,
          cpc: row.cpc ? Number(row.cpc) : null,
          difficulty: row.difficulty,
          competition: row.competition ? Number(row.competition) : null,
          competition_level: row.competition_level,
          monthly_searches: row.monthly_searches_json
            ? typeof row.monthly_searches_json === "string"
              ? JSON.parse(row.monthly_searches_json)
              : row.monthly_searches_json
            : undefined,
        };

        cachedMap.set(row.keyword, item);
        foundKeywords.add(row.keyword);

        // Populate L1 cache with 14-day TTL
        const cacheKey = `seo:kw:${normalizedCountry}:${row.keyword}`;
        this.set(cacheKey, item, 14 * 86400);
      }

      for (const kw of needDbLookup) {
        if (!foundKeywords.has(kw)) {
          missing.push(kw);
        }
      }
    } catch (dbErr) {
      console.warn("[CacheService] L2 DB lookup warning:", dbErr);
      missing.push(...needDbLookup);
    }

    return { cached: cachedMap, missing };
  }

  /**
   * Save Newly Fetched Keyword Metrics into both L1 and L2 Caches
   */
  public async saveKeywordMetrics(
    metrics: KeywordMetricsItem[],
    country: string = "us",
    ttlDays: number = 30
  ): Promise<void> {
    if (metrics.length === 0) return;

    const normalizedCountry = country.toLowerCase().trim();
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    for (const item of metrics) {
      const normalizedKw = item.keyword.toLowerCase().trim();

      // 1. Save to L1
      const cacheKey = `seo:kw:${normalizedCountry}:${normalizedKw}`;
      await this.set(cacheKey, item, 14 * 86400);

      // 2. Save/Upsert to L2 PostgreSQL
      try {
        await DB.raw(
          `
          INSERT INTO seo_keyword_cache 
            (keyword, country, search_volume, cpc, difficulty, competition, competition_level, monthly_searches_json, expires_at)
          VALUES 
            (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (keyword, country) 
          DO UPDATE SET 
            search_volume = EXCLUDED.search_volume,
            cpc = EXCLUDED.cpc,
            difficulty = EXCLUDED.difficulty,
            competition = EXCLUDED.competition,
            competition_level = EXCLUDED.competition_level,
            monthly_searches_json = EXCLUDED.monthly_searches_json,
            expires_at = EXCLUDED.expires_at,
            created_at = CURRENT_TIMESTAMP
        `,
          [
            normalizedKw,
            normalizedCountry,
            item.search_volume || null,
            item.cpc || null,
            item.difficulty || null,
            item.competition || null,
            item.competition_level || null,
            item.monthly_searches ? JSON.stringify(item.monthly_searches) : null,
            expiresAt,
          ]
        );
      } catch (err) {
        // Non-blocking upsert error
        console.warn(`[CacheService] Failed to upsert kw "${normalizedKw}":`, err);
      }
    }
  }
}

export default CacheService;
