// src/services/content-optimizer.service.ts

export interface SemanticEntityRecommendation {
  entity: string;
  recommendedCount: number;
  currentCount: number;
  status: "missing" | "needs_more" | "optimal" | "too_many";
}

export interface ContentOptimizationReport {
  targetKeyword: string;
  contentScore: number; // 0 - 100
  wordCount: number;
  recommendedWordCount: { min: number; max: number };
  characterCount: number;
  readingTimeMinutes: number;
  readability: {
    fleschKincaidScore: number; // 0 - 100
    level: string; // "Easy to read", "Standard", "Difficult"
  };
  keywordDensity: {
    keyword: string;
    count: number;
    densityPercent: number;
    status: "low" | "optimal" | "high";
  };
  headings: {
    h1Count: number;
    h2Count: number;
    h3Count: number;
    h1Tags: string[];
  };
  semanticEntities: SemanticEntityRecommendation[];
  actionableTips: string[];
}

class ContentOptimizerService {
  /**
   * Analyze article content against a target keyword
   */
  public analyzeContent(
    content: string,
    targetKeyword: string = ""
  ): ContentOptimizationReport {
    const rawHtml = content || "";
    // Strip HTML tags for word counting
    const plainText = rawHtml
      .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, "")
      .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const words = plainText ? plainText.split(/\s+/) : [];
    const wordCount = words.length;
    const characterCount = plainText.length;
    const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

    // Target Keyword Analysis
    const cleanKw = targetKeyword.toLowerCase().trim();
    let kwCount = 0;
    if (cleanKw) {
      const regex = new RegExp(`\\b${cleanKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      kwCount = (plainText.match(regex) || []).length;
    }

    const densityPercent = wordCount > 0 ? Math.round((kwCount / wordCount) * 1000) / 10 : 0;
    const densityStatus: "low" | "optimal" | "high" =
      densityPercent < 0.6 ? "low" : densityPercent <= 2.2 ? "optimal" : "high";

    // Readability Analysis (Flesch-Kincaid formula)
    const sentences = (plainText.match(/[^.!?]+[.!?]+/g) || [plainText]).length;
    const syllables = this.countSyllablesInText(words);
    const fleschScore = this.calculateFleschKincaid(wordCount, sentences, syllables);

    const readabilityLevel =
      fleschScore >= 80
        ? "Easy to read (6th grade)"
        : fleschScore >= 60
        ? "Standard & Engaging (8th-9th grade)"
        : fleschScore >= 40
        ? "Moderately Complex (College level)"
        : "Difficult & Academic";

    // Heading Analysis
    const h1Matches = [...rawHtml.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)];
    const h2Matches = [...rawHtml.matchAll(/<h2[^>]*>/gi)];
    const h3Matches = [...rawHtml.matchAll(/<h3[^>]*>/gi)];

    const h1Tags = h1Matches.map((m) => m[1].replace(/<[^>]*>/g, "").trim());
    const h1Count = h1Tags.length;
    const h2Count = h2Matches.length;
    const h3Count = h3Matches.length;

    // Semantic LSI Entities Generator & Checker
    const semanticEntities = this.generateSemanticEntities(cleanKw, plainText);

    // Compute Overall Content Score (0 - 100)
    let score = 20;

    // Word count points (up to 30)
    if (wordCount >= 1000) score += 30;
    else if (wordCount >= 500) score += 20;
    else if (wordCount >= 250) score += 10;

    // Keyword density points (up to 20)
    if (densityStatus === "optimal") score += 20;
    else if (densityPercent > 0) score += 10;

    // Headings structure (up to 15)
    if (h1Count === 1) score += 8;
    if (h2Count >= 2) score += 7;

    // Semantic entities coverage (up to 20)
    const coveredEntities = semanticEntities.filter((e) => e.currentCount > 0).length;
    const coverageRatio = semanticEntities.length > 0 ? coveredEntities / semanticEntities.length : 0;
    score += Math.round(coverageRatio * 15);

    // Readability bonus (up to 5)
    if (fleschScore >= 55) score += 5;

    const contentScore = Math.min(100, Math.max(10, score));

    // Actionable Tips
    const actionableTips: string[] = [];
    if (wordCount < 800) {
      actionableTips.push(`Aim for at least 800-1,200 words to compete with top ranking articles (currently ${wordCount} words).`);
    }
    if (h1Count === 0) {
      actionableTips.push("Add a main <h1> heading containing your primary target keyword.");
    } else if (h1Count > 1) {
      actionableTips.push(`You have ${h1Count} <h1> headings. Consolidate to a single <h1> heading for better indexing.`);
    }
    if (h2Count < 2) {
      actionableTips.push("Break your article into structured sub-sections using at least two <h2> subheadings.");
    }
    if (densityStatus === "low" && cleanKw) {
      actionableTips.push(`Your target keyword '${cleanKw}' appears ${kwCount} times (${densityPercent}%). Mention it in your first paragraph and headers.`);
    } else if (densityStatus === "high") {
      actionableTips.push(`Keyword density is ${densityPercent}%. Reduce repetitions to prevent Google keyword stuffing penalties.`);
    }
    const missingEntities = semanticEntities.filter((e) => e.status === "missing");
    if (missingEntities.length > 0) {
      actionableTips.push(`Include missing topic entities like "${missingEntities.slice(0, 3).map((e) => e.entity).join('", "')}".`);
    }

    return {
      targetKeyword,
      contentScore,
      wordCount,
      recommendedWordCount: { min: 1200, max: 1800 },
      characterCount,
      readingTimeMinutes,
      readability: {
        fleschKincaidScore: fleschScore,
        level: readabilityLevel,
      },
      keywordDensity: {
        keyword: targetKeyword,
        count: kwCount,
        densityPercent,
        status: densityStatus,
      },
      headings: {
        h1Count,
        h2Count,
        h3Count,
        h1Tags,
      },
      semanticEntities,
      actionableTips,
    };
  }

  private countSyllablesInText(words: string[]): number {
    let total = 0;
    for (const word of words) {
      const clean = word.toLowerCase().replace(/[^a-z]/g, "");
      if (clean.length <= 3) {
        total += 1;
        continue;
      }
      const matches = clean.match(/[aeiouy]{1,2}/g);
      total += matches ? matches.length : 1;
    }
    return Math.max(words.length, total);
  }

  private calculateFleschKincaid(words: number, sentences: number, syllables: number): number {
    if (words === 0 || sentences === 0) return 70;
    // Standard Flesch Reading Ease Formula: 206.835 - 1.015*(words/sentences) - 84.6*(syllables/words)
    const score = 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  private generateSemanticEntities(
    targetKeyword: string,
    plainText: string
  ): SemanticEntityRecommendation[] {
    const defaultEntities = [
      "best practices",
      "step by step guide",
      "strategy",
      "tools",
      "optimization",
      "analysis",
      "ranking factors",
      "performance",
    ];

    const kwLower = targetKeyword.toLowerCase();
    const specificEntities: Record<string, string[]> = {
      seo: ["backlinks", "keyword research", "organic search", "search console", "serp", "meta tags", "crawler"],
      marketing: ["conversion rate", "audience", "campaign", "roi", "leads", "funnel", "call to action"],
      content: ["readability", "structure", "engagement", "storytelling", "grammar", "formatting"],
    };

    let targetEntities = defaultEntities;
    for (const [key, list] of Object.entries(specificEntities)) {
      if (kwLower.includes(key)) {
        targetEntities = [...list, ...defaultEntities.slice(0, 4)];
        break;
      }
    }

    const lowerText = plainText.toLowerCase();

    return targetEntities.map((entity) => {
      const regex = new RegExp(`\\b${entity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      const currentCount = (lowerText.match(regex) || []).length;
      const recommendedCount = Math.max(1, Math.min(4, Math.round(plainText.length / 800)));

      let status: SemanticEntityRecommendation["status"] = "missing";
      if (currentCount >= recommendedCount) status = "optimal";
      else if (currentCount > 0) status = "needs_more";

      return {
        entity,
        recommendedCount,
        currentCount,
        status,
      };
    });
  }
}

export default ContentOptimizerService;
