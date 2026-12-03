import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';

export const MAX_FEEDBACK_LENGTH = 1000;

export class CreateDesignFeedbackDto {
  @IsString()
  @MinLength(2)
  @MaxLength(MAX_FEEDBACK_LENGTH)
  body: string;
}

export class SetFeedbackHiddenDto {
  @IsBoolean()
  hidden: boolean;
}
