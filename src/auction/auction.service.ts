import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { OpenRtbBidRequestDto } from './dto/openrtb-bid-request.dto';
import { Campaign } from './entities/campaign.entity';
import { AuctionEvent } from './entities/event.entity';
import { RedisService } from './redis.service';

type AuctionCandidate = {
  campaign: Campaign;
  adjustedBid: number;
};

type AuctionResponse = {
  id: string;
  seatbid: Array<{
    seat: string;
    bid: Array<{
      id: string;
      impid: string;
      price: number;
      adomain: string[];
      adm: string;
      crid: string;
      w: number;
      h: number;
    }>;
  }>;
  cur: string;
  nbr?: number;
  meta: {
    cacheHit: boolean;
    candidates: number;
    latencyMs: number;
  };
};

@Injectable()
export class AuctionService implements OnModuleInit {
  private readonly logger = new Logger(AuctionService.name);
  private readonly cacheTtlSeconds: number;
  private readonly timeoutMs: number;
  private readonly defaultCurrency: string;

  constructor(
    @InjectRepository(Campaign)
    private readonly campaignRepository: Repository<Campaign>,
    @InjectRepository(AuctionEvent)
    private readonly eventRepository: Repository<AuctionEvent>,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    this.cacheTtlSeconds = Number(configService.get('CACHE_TTL_SECONDS', 15));
    this.timeoutMs = Number(configService.get('AUCTION_TIMEOUT_MS', 120));
    this.defaultCurrency = configService.get('DEFAULT_CURRENCY', 'KRW');
  }

  async onModuleInit(): Promise<void> {
    const campaignCount = await this.campaignRepository.count();

    if (campaignCount === 0) {
      await this.campaignRepository.save([
        this.campaignRepository.create({
          code: 'ACME_HOMEPAGE_TOP',
          advertiser: 'Acme',
          creativeUrl: 'https://cdn.example.com/acme-top-banner.png',
          bidCpm: 2.5,
          budgetLimit: 1000,
          spentBudget: 50,
          active: true,
          supportedFormats: ['banner', 'display'],
          domains: ['news.example.com', 'sports.example.com'],
          pacingWeight: 100,
        }),
        this.campaignRepository.create({
          code: 'FOODAPP_RETARGET',
          advertiser: 'FoodApp',
          creativeUrl: 'https://cdn.example.com/foodapp-300x250.png',
          bidCpm: 3.1,
          budgetLimit: 1500,
          spentBudget: 240,
          active: true,
          supportedFormats: ['banner'],
          domains: ['news.example.com'],
          pacingWeight: 85,
        }),
        this.campaignRepository.create({
          code: 'FINTECH_AWARENESS',
          advertiser: 'FinTech Labs',
          creativeUrl: 'https://cdn.example.com/fintech-awareness.png',
          bidCpm: 1.8,
          budgetLimit: 500,
          spentBudget: 470,
          active: true,
          supportedFormats: ['banner', 'native'],
          domains: ['finance.example.com'],
          pacingWeight: 40,
        }),
      ]);

      this.logger.log('Seeded default campaigns into SQLite.');
    }
  }

  async runAuction(request: OpenRtbBidRequestDto): Promise<AuctionResponse> {
    const startedAt = Date.now();
    const imp = this.getPrimaryImp(request);
    const cacheKey = this.buildCacheKey(request.id, imp.id);
    const cached = await this.redisService.getJson<AuctionResponse>(cacheKey);

    if (cached) {
      return {
        ...cached,
        meta: {
          ...cached.meta,
          cacheHit: true,
        },
      };
    }

    const candidates = await this.findCandidates(request);
    const winner = this.pickWinner(candidates, imp.bidfloor ?? 0);
    const latencyMs = Math.min(Date.now() - startedAt, this.timeoutMs);

    await this.eventRepository.save(
      this.eventRepository.create({
        requestId: request.id,
        impId: imp.id,
        siteDomain: request.site.domain,
        bidFloor: imp.bidfloor ?? 0,
        winnerCampaignCode: winner?.campaign.code ?? null,
        clearingPrice: winner?.adjustedBid ?? null,
        latencyMs,
      }),
    );

    const response: AuctionResponse = {
      id: request.id,
      seatbid: winner
        ? [
            {
              seat: winner.campaign.advertiser,
              bid: [
                {
                  id: `${request.id}-${winner.campaign.code}`,
                  impid: imp.id,
                  price: Number(winner.adjustedBid.toFixed(4)),
                  adomain: winner.campaign.domains,
                  adm: winner.campaign.creativeUrl,
                  crid: winner.campaign.code,
                  w: imp.banner?.w ?? 300,
                  h: imp.banner?.h ?? 250,
                },
              ],
            },
          ]
        : [],
      cur: request.cur ?? this.defaultCurrency,
      nbr: winner ? undefined : 0,
      meta: {
        cacheHit: false,
        candidates: candidates.length,
        latencyMs,
      },
    };

    await this.redisService.setJson(cacheKey, response, this.cacheTtlSeconds);

    return response;
  }

  private async findCandidates(request: OpenRtbBidRequestDto): Promise<AuctionCandidate[]> {
    const imp = this.getPrimaryImp(request);
    const requestedFormats = imp.banner?.format ?? ['banner'];

    const campaigns = await this.campaignRepository.find({
      where: {
        active: true,
      },
    });

    return campaigns
      .filter((campaign) => this.canServeDomain(campaign, request.site.domain))
      .filter((campaign) => this.matchesFormat(campaign, requestedFormats))
      .filter((campaign) => campaign.spentBudget < campaign.budgetLimit)
      .map((campaign) => ({
        campaign,
        adjustedBid: this.applyPacing(campaign),
      }))
      .sort((left, right) => right.adjustedBid - left.adjustedBid);
  }

  private pickWinner(candidates: AuctionCandidate[], bidFloor: number): AuctionCandidate | null {
    return candidates.find((candidate) => candidate.adjustedBid >= bidFloor) ?? null;
  }

  private canServeDomain(campaign: Campaign, siteDomain: string): boolean {
    return campaign.domains.length === 0 || campaign.domains.includes(siteDomain);
  }

  private matchesFormat(campaign: Campaign, requestedFormats: string[]): boolean {
    return requestedFormats.some((format) => campaign.supportedFormats.includes(format));
  }

  private applyPacing(campaign: Campaign): number {
    const budgetRatio = campaign.budgetLimit === 0 ? 0 : campaign.spentBudget / campaign.budgetLimit;
    const pacingFactor = Math.max(0.1, campaign.pacingWeight / 100 - budgetRatio * 0.2);

    return campaign.bidCpm * pacingFactor;
  }

  private buildCacheKey(requestId: string, impressionId: string): string {
    return `ssp:auction:${requestId}:${impressionId}`;
  }

  private getPrimaryImp(request: OpenRtbBidRequestDto) {
    const [imp] = request.imp;

    if (!imp) {
      throw new Error('At least one impression is required.');
    }

    return imp;
  }
}
