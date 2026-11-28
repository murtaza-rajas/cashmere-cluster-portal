import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewDesignDto {
  @IsIn(['APPROVE', 'REQUEST_CHANGES'])
  decision: 'APPROVE' | 'REQUEST_CHANGES';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
