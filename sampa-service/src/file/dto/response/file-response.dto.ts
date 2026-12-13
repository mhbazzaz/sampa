import { ApiProperty } from '@nestjs/swagger';

class UploadedFileDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  referenceId: string;

  @ApiProperty({ description: 'Original filename' })
  name: string;

  @ApiProperty({ description: 'Full file path to store in attachments' })
  path: string;
}

export class FileResponseDto {
  @ApiProperty()
  message: string;

  @ApiProperty()
  data: UploadedFileDto;

  @ApiProperty()
  statusCode: number;

  constructor(partial: Partial<FileResponseDto>) {
    Object.assign(this, partial);
  }
}
