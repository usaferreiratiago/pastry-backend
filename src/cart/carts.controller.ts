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
import { CartsService } from './carts.service';
import { CreateCartDto, QueryCartsDto, UpdateCartDto } from './dto/cart.dto';

@Controller('carts')
export class CartsController {
  constructor(private readonly cartsService: CartsService) {}

  @Get()
  findAll(@Query() query: QueryCartsDto) {
    const data = this.cartsService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.cartsService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateCartDto) {
    return { data: this.cartsService.create(dto) };
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCartDto) {
    return { data: this.cartsService.update(id, dto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') id: string) {
    return { data: this.cartsService.remove(id) };
  }
}
