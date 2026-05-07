import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuctionController } from './auction.controller';
import { AuctionService } from './auction.service';
import { Campaign } from './entities/campaign.entity';
import { AuctionEvent } from './entities/event.entity';
import { RedisService } from './redis.service';

@Module({
  imports: [TypeOrmModule.forFeature([Campaign, AuctionEvent])],
  controllers: [AuctionController],
  providers: [AuctionService, RedisService],
  exports: [AuctionService],
})
export class AuctionModule {}
