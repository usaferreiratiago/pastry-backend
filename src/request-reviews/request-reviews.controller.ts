import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  PreviewRequestReviewDto,
  SubmitRequestReviewDto,
} from './dto/request-review.dto';
import { RequestReviewsService } from './request-reviews.service';

@Controller('request-reviews')
export class RequestReviewsController {
  constructor(private readonly requestReviewsService: RequestReviewsService) {}

  @Get()
  listSubmitted() {
    const data = this.requestReviewsService.listSubmitted();
    return { data, total: data.length };
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: PreviewRequestReviewDto) {
    return { data: this.requestReviewsService.preview(dto) };
  }

  @Post('submit')
  @HttpCode(HttpStatus.CREATED)
  submit(@Body() dto: SubmitRequestReviewDto) {
    return { data: this.requestReviewsService.submit(dto) };
  }
}
