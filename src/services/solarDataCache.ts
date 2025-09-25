interface CachedSolarData {
  buildingInsights: any;
  dataLayers: any;
  formattedData: any;
  coordinates: { lat: number; lng: number };
  timestamp: string;
  cacheKey: string;
}

interface SolarCacheEntry {
  data: CachedSolarData;
  expiresAt: number;
}

export class SolarDataCacheService {
  private static readonly CACHE_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours
  private static readonly CACHE_KEY_PREFIX = "solar_cache_";
  private static readonly MAX_CACHE_ENTRIES = 100;

  /**
   * Generate a cache key based on coordinates with precision to ~100m
   * This prevents excessive API calls for nearby locations
   */
  private static generateCacheKey(latitude: number, longitude: number): string {
    // Round to 3 decimal places (~100m precision)
    const lat = Math.round(latitude * 1000) / 1000;
    const lng = Math.round(longitude * 1000) / 1000;
    return `${this.CACHE_KEY_PREFIX}${lat}_${lng}`;
  }

  /**
   * Check if cached data exists and is still valid
   */
  static getCachedData(
    latitude: number,
    longitude: number
  ): CachedSolarData | null {
    try {
      const cacheKey = this.generateCacheKey(latitude, longitude);
      const cached = localStorage.getItem(cacheKey);

      if (!cached) return null;

      const entry: SolarCacheEntry = JSON.parse(cached);

      // Check if cache has expired
      if (Date.now() > entry.expiresAt) {
        localStorage.removeItem(cacheKey);
        return null;
      }

      return entry.data;
    } catch (error) {
      console.warn("Failed to retrieve cached solar data:", error);
      return null;
    }
  }

  /**
   * Cache solar data for future use
   */
  static setCachedData(
    latitude: number,
    longitude: number,
    solarData: {
      buildingInsights: any;
      dataLayers: any;
      formattedData: any;
    }
  ): void {
    try {
      const cacheKey = this.generateCacheKey(latitude, longitude);
      const cachedData: CachedSolarData = {
        ...solarData,
        coordinates: { lat: latitude, lng: longitude },
        timestamp: new Date().toISOString(),
        cacheKey,
      };

      const entry: SolarCacheEntry = {
        data: cachedData,
        expiresAt: Date.now() + this.CACHE_DURATION_MS,
      };

      localStorage.setItem(cacheKey, JSON.stringify(entry));
      this.cleanupOldEntries();
    } catch (error) {
      console.warn("Failed to cache solar data:", error);
    }
  }

  /**
   * Clean up old cache entries to prevent localStorage bloat
   */
  private static cleanupOldEntries(): void {
    try {
      const keys = Object.keys(localStorage).filter((key) =>
        key.startsWith(this.CACHE_KEY_PREFIX)
      );

      // If we have too many entries, remove the oldest ones
      if (keys.length > this.MAX_CACHE_ENTRIES) {
        const entries = keys.map((key) => {
          try {
            const entry: SolarCacheEntry = JSON.parse(
              localStorage.getItem(key) || ""
            );
            return { key, timestamp: entry.data.timestamp };
          } catch {
            return { key, timestamp: "1970-01-01T00:00:00.000Z" };
          }
        });

        // Sort by timestamp (oldest first)
        entries.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

        // Remove oldest entries
        const toRemove = entries.slice(
          0,
          keys.length - this.MAX_CACHE_ENTRIES + 10
        );
        toRemove.forEach(({ key }) => localStorage.removeItem(key));
      }

      // Remove expired entries
      keys.forEach((key) => {
        try {
          const entry: SolarCacheEntry = JSON.parse(
            localStorage.getItem(key) || ""
          );
          if (Date.now() > entry.expiresAt) {
            localStorage.removeItem(key);
          }
        } catch {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      console.warn("Failed to cleanup solar cache:", error);
    }
  }

  /**
   * Clear all cached solar data
   */
  static clearCache(): void {
    try {
      const keys = Object.keys(localStorage).filter((key) =>
        key.startsWith(this.CACHE_KEY_PREFIX)
      );
      keys.forEach((key) => localStorage.removeItem(key));
    } catch (error) {
      console.warn("Failed to clear solar cache:", error);
    }
  }

  /**
   * Get cache statistics
   */
  static getCacheStats(): {
    totalEntries: number;
    totalSize: number;
    oldestEntry: string | null;
    newestEntry: string | null;
  } {
    try {
      const keys = Object.keys(localStorage).filter((key) =>
        key.startsWith(this.CACHE_KEY_PREFIX)
      );

      let totalSize = 0;
      let oldestEntry: string | null = null;
      let newestEntry: string | null = null;

      keys.forEach((key) => {
        try {
          const value = localStorage.getItem(key) || "";
          totalSize += value.length;

          const entry: SolarCacheEntry = JSON.parse(value);
          const timestamp = entry.data.timestamp;

          if (!oldestEntry || timestamp < oldestEntry) {
            oldestEntry = timestamp;
          }
          if (!newestEntry || timestamp > newestEntry) {
            newestEntry = timestamp;
          }
        } catch {
          // Skip invalid entries
        }
      });

      return {
        totalEntries: keys.length,
        totalSize,
        oldestEntry,
        newestEntry,
      };
    } catch (error) {
      console.warn("Failed to get cache stats:", error);
      return {
        totalEntries: 0,
        totalSize: 0,
        oldestEntry: null,
        newestEntry: null,
      };
    }
  }
}

/**
 * For production environments, you might want to store solar data in Supabase
 * to share cache across users and reduce API costs
 */
export class SolarDataSupabaseCache {
  /**
   * Production caching strategy using Supabase
   *
   * Table structure:
   * - id (uuid, primary key)
   * - cache_key (text, unique index)
   * - latitude (float)
   * - longitude (float)
   * - solar_data (jsonb)
   * - created_at (timestamp)
   * - expires_at (timestamp)
   *
   * Benefits:
   * - Shared cache across all users
   * - Reduced API costs
   * - Better performance
   * - Analytics on popular locations
   */

  static async getCachedData(
    latitude: number,
    longitude: number
  ): Promise<CachedSolarData | null> {
    // Implementation would use Supabase client
    // This is a template for production use
    console.log("Production Supabase cache lookup for:", {
      latitude,
      longitude,
    });
    return null;
  }

  static async setCachedData(
    latitude: number,
    longitude: number,
    solarData: any
  ): Promise<void> {
    // Implementation would use Supabase client
    console.log("Production Supabase cache store for:", {
      latitude,
      longitude,
    });
  }
}
