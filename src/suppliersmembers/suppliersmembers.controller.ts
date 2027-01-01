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
  CreateSupplierMemberDto,
  QuerySupplierMembersDto,
  UpdateSupplierMemberDto,
} from './dto/suppliermember.dto';
import { SuppliersMembersService } from './suppliersmembers.service';

@Controller('supplier-members')
export class SuppliersMembersController {
  constructor(
    private readonly suppliersMembersService: SuppliersMembersService,
  ) {}

  @Get()
  findAll(@Query() query: QuerySupplierMembersDto) {
    const data = this.suppliersMembersService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.suppliersMembersService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateSupplierMemberDto) {
    return { data: this.suppliersMembersService.create(dto) };
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSupplierMemberDto) {
    return { data: this.suppliersMembersService.update(id, dto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') id: string) {
    return { data: this.suppliersMembersService.remove(id) };
  }
}
