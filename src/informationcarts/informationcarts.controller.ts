import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  GenerateMcpRegulationDto,
  QueryCartRegulationsDto,
  UpsertCartRegulationDto,
} from './dto/informationcart.dto';
import { InformationCartsService } from './informationcarts.service';

@Controller('cart-regulations')
export class InformationCartsController {
  constructor(
    private readonly informationCartsService: InformationCartsService,
  ) {}

  @Get()
  findAll(
    @Query() query: QueryCartRegulationsDto,
    @Headers('x-actor-role') actorRole?: string,
  ) {
    this.informationCartsService.assertCanManage(actorRole);
    const data = this.informationCartsService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':regionKey')
  findByRegionKey(
    @Param('regionKey') regionKey: string,
    @Headers('x-actor-role') actorRole?: string,
  ) {
    this.informationCartsService.assertCanManage(actorRole);
    return { data: this.informationCartsService.findByRegionKey(regionKey) };
  }

  @Post()
  upsert(
    @Body() dto: UpsertCartRegulationDto,
    @Headers('x-actor-role') actorRole?: string,
  ) {
    this.informationCartsService.assertCanManage(actorRole);
    return { data: this.informationCartsService.upsert(dto) };
  }

  @Post('mcp-generate')
  generateViaMcp(
    @Body() dto: GenerateMcpRegulationDto,
    @Headers('x-actor-role') actorRole?: string,
  ) {
    this.informationCartsService.assertCanManage(actorRole);
    const result = this.informationCartsService.generateViaMcp(dto);
    return { data: result.record, fromCache: result.fromCache };
  }
}
