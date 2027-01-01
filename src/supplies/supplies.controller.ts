import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateSupplyDto,
  QuerySuppliesDto,
  UpdateSupplyDto,
} from './dto/supplie.dto';
import { SuppliesService } from './supplies.service';

@Controller('supplies')
export class SuppliesController {
  constructor(private readonly suppliesService: SuppliesService) {}

  @Get()
  findAll(@Query() query: QuerySuppliesDto) {
    const data = this.suppliesService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.suppliesService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateSupplyDto) {
    return { data: this.suppliesService.create(dto) };
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSupplyDto) {
    return { data: this.suppliesService.update(id, dto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') id: string) {
    return { data: this.suppliesService.remove(id) };
  }
}
