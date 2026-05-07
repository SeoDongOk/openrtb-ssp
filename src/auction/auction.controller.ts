import { Body, Controller, Post } from '@nestjs/common';

import { AuctionService } from './auction.service';
import { OpenRtbBidRequestDto } from './dto/openrtb-bid-request.dto';

@Controller('openrtb')
export class AuctionController {
  constructor(private readonly auctionService: AuctionService) {}

  @Post('bid')
  handleBid(@Body() request: OpenRtbBidRequestDto) {
    return this.auctionService.runAuction(request);
  }
}
