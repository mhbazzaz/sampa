import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentMember } from 'src/common/decorators/current-member.decorators';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { InternalCommunicationGuard } from 'src/common/guards/internal-communication.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { Member } from 'src/member/entities/member.entity';
import { FindAllAssetTypeDto } from '../dto/input/find-all-asset-type-quey.dto';
import { GetAssetDto } from '../dto/response/get-asset.dto';
import { AssetTypeService } from '../services/asset-type.service';

@Controller()
export class AssetTypeController {
  constructor(private readonly assetTypeService: AssetTypeService) {}

  //------------------------------
  @ApiTags('Admin / Asset-Type')
  @ApiOperation({ summary: 'Get All Asset Types' })
  @ApiCreatedResponse({
    type: GetAssetDto,
  })
  @UseGuards(AdminGuard)
  @Get('admin/asset-type')
  async findAllAdminScope(@Query() query: FindAllAssetTypeDto) {
    const data = await this.assetTypeService.findAllPagination(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }

  //------------------------------
  @ApiTags('Admin / Asset-Type')
  @ApiOperation({ summary: 'Get All Asset Types' })
  @ApiCreatedResponse({
    type: GetAssetDto,
  })
  @UseGuards(InternalCommunicationGuard)
  @Get('asset-type/internal')
  async findAllScopeInternal() {
    const data = await this.assetTypeService.findAllScopeInternal();
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: data,
    });
  }

  //------------------------------
  @ApiTags('Admin / Asset-Type')
  @ApiOperation({ summary: 'Get One Asset Type' })
  @ApiCreatedResponse({
    type: GetAssetDto,
  })
  @UseGuards(AdminGuard)
  @Get('admin/asset-type/:id')
  async findOneAdminScope(@Param('id') id: string): Promise<GetAssetDto> {
    const result = await this.assetTypeService.findOne({ where: { id } });
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Asset-Type')
  @ApiOperation({ summary: 'Get One Asset Type' })
  @ApiCreatedResponse({
    type: GetAssetDto,
  })
  @UseGuards(UserGuard)
  @Get('asset-type/:id')
  async findOneUserScope(
    @Param('id') id: string,
    @CurrentMember() member: Member,
  ): Promise<GetAssetDto> {
    const result = await this.assetTypeService.findOneUserScope(id, member);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }
}
