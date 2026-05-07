import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly memoryCache = new Map<string, string>();
  private readonly redis?: Redis;

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('REDIS_URL');

    if (!redisUrl) {
      this.logger.warn('REDIS_URL is missing. Falling back to in-memory cache.');
      return;
    }

    this.redis = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });

    this.redis.on('error', (error) => {
      this.logger.warn(`Redis unavailable, using in-memory cache instead: ${error.message}`);
    });

    void this.redis.connect().catch((error: Error) => {
      this.logger.warn(`Redis initial connection failed: ${error.message}`);
    });
  }

  async getJson<T>(key: string): Promise<T | null> {
    const value = this.redis ? await this.redis.get(key).catch(() => null) : this.memoryCache.get(key) ?? null;

    if (!value) {
      return null;
    }

    return JSON.parse(value) as T;
  }

  async setJson(key: string, payload: unknown, ttlSeconds: number): Promise<void> {
    const serialized = JSON.stringify(payload);

    if (this.redis) {
      await this.redis.set(key, serialized, 'EX', ttlSeconds).catch(() => {
        this.memoryCache.set(key, serialized);
      });
      return;
    }

    this.memoryCache.set(key, serialized);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }
}
