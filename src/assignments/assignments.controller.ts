import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { AssignmentsService } from './assignments.service';
import {
  ChooseAssignmentLocationDto,
  CloseAssignmentSessionDto,
  InitAssignmentSessionDto,
  type AssignmentScreen,
} from './dto/assignment.dto';

@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get('sessions/:userId')
  getSession(@Param('userId') userId: string) {
    return { data: this.assignmentsService.getSession(userId) };
  }

  @Post('sessions')
  initSession(@Body() dto: InitAssignmentSessionDto) {
    return { data: this.assignmentsService.initSession(dto) };
  }

  @Put('sessions/:userId/location')
  chooseLocation(
    @Param('userId') userId: string,
    @Body() dto: ChooseAssignmentLocationDto,
  ) {
    return { data: this.assignmentsService.chooseLocation(userId, dto) };
  }

  @Post('sessions/:userId/refresh')
  @HttpCode(HttpStatus.OK)
  refreshLocations(@Param('userId') userId: string) {
    return { data: this.assignmentsService.refreshLocations(userId) };
  }

  @Put('sessions/:userId/screen/:screen')
  setScreen(
    @Param('userId') userId: string,
    @Param('screen') screen: AssignmentScreen,
  ) {
    return { data: this.assignmentsService.setScreen(userId, screen) };
  }

  @Post('sessions/:userId/close')
  @HttpCode(HttpStatus.OK)
  closeSession(
    @Param('userId') userId: string,
    @Body() dto: CloseAssignmentSessionDto,
  ) {
    return { data: this.assignmentsService.closeSession(userId, dto) };
  }
}
