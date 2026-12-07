import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDate, IsOptional, IsString } from 'class-validator';

export class GetCartableDto {
  @ApiProperty()
  @IsDate()
  @Transform(({ value }) => new Date(value))
  @IsOptional()
  requestLastUpdatedAt?: Date;

  @ApiProperty()
  @IsDate()
  @Transform(({ value }) => new Date(value))
  @IsOptional()
  layerLastUpdatedAt?: Date;

  @ApiProperty()
  @IsString()
  @IsOptional()
  layerLastId?: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  requestLastId?: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  baseline?: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  requestNumber?: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  environment?: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  state?: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  orderBy?: 'updatedAt' | 'id' | 'createdAt';

  @ApiProperty()
  @IsString()
  @IsOptional()
  orderDirection?: 'ASC' | 'DESC';
}
