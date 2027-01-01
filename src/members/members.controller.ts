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
  CreateMemberDto,
  QueryMembersDto,
  UpdateMemberDto,
} from './dto/member.dto';
import { MembersService } from './members.service';

@Controller('members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  findAll(@Query() query: QueryMembersDto) {
    const data = this.membersService.findAll(query);
    return { data, total: data.length };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return { data: this.membersService.findOne(id) };
  }

  @Post()
  create(@Body() dto: CreateMemberDto) {
    return { data: this.membersService.create(dto) };
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateMemberDto) {
    return { data: this.membersService.update(id, dto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') id: string) {
    return { data: this.membersService.remove(id) };
  }
}
