import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CreateExpressInterestDto } from '@/barn/express-interest/dto/create-express-interest.dto';
import { ExpressInterestService } from '@/barn/express-interest/express-interest.service';

@Controller('barn')
export class ExpressInterestController {
  constructor(
    private readonly expressInterestService: ExpressInterestService,
  ) {}

  @Post('express-interest')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit a Barn expression of interest' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Zoho Forms accepted the record',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The request body failed validation',
  })
  @ApiResponse({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'Zoho Forms is unavailable',
  })
  submit(@Body() answers: CreateExpressInterestDto): Promise<{ id: string }> {
    return this.expressInterestService.submit(answers);
  }
}
