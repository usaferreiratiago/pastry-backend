import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  IssueCodeDto,
  LoginDto,
  ResetPasswordDto,
  VerifyCodeDto,
} from './dto/sign-in.dto';
import { SignInsService } from './sign-ins.service';

@Controller('sign-ins')
export class SignInsController {
  constructor(private readonly signInsService: SignInsService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return { data: this.signInsService.login(dto) };
  }

  @Post('codes')
  @HttpCode(HttpStatus.CREATED)
  issueCode(@Body() dto: IssueCodeDto) {
    return { data: this.signInsService.issueCode(dto) };
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  verifyCode(@Body() dto: VerifyCodeDto) {
    return { data: this.signInsService.verifyCode(dto) };
  }

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return { data: this.signInsService.resetPassword(dto) };
  }
}
