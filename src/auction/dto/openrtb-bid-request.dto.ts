import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class BannerDto {
  @IsOptional()
  @IsNumber()
  w?: number;

  @IsOptional()
  @IsNumber()
  h?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  format?: string[];
}

class ImpressionDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsOptional()
  @IsNumber()
  bidfloor?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => BannerDto)
  banner?: BannerDto;
}

class SiteDto {
  @IsString()
  domain!: string;
}

class DeviceDto {
  @IsOptional()
  @IsString()
  ua?: string;

  @IsOptional()
  @IsString()
  ip?: string;
}

export class OpenRtbBidRequestDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ImpressionDto)
  imp!: ImpressionDto[];

  @ValidateNested()
  @Type(() => SiteDto)
  site!: SiteDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceDto)
  device?: DeviceDto;

  @IsOptional()
  @IsString()
  cur?: string;
}
