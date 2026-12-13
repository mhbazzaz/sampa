import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  SetMetadata,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { I18nService } from 'nestjs-i18n';
import { FileTypes, ProcessEnum } from 'src/common/enums';
import { ActionEnum } from 'src/common/enums/action.enum';
import { AuthorizationMetaDataEnum } from 'src/common/enums/authorization-meta-data.enum';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { multerOptions } from 'src/common/multer-config/file-storage';
import { Dotenv } from 'src/config/dotenv';
import { CreateFileDto } from '../dto/input/create-file.dto';
import { FileResponseDto } from '../dto/response/file-response.dto';
import { FileService } from '../services/file.service';

@ApiTags('Files')
@Controller('file')
export class FileController {
  constructor(
    private readonly fileService: FileService,
    private readonly i18nService: I18nService,
  ) {}

  //----------------------------------
  @ApiOperation({ summary: 'Upload New File' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: Object.values(FileTypes),
        },
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['type', 'file'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'File has been saved successfully!',
    type: FileResponseDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, ActionEnum.Upload)
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', multerOptions))
  async upload(
    @Body() data: CreateFileDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException(
        this.i18nService.t('validation.IsNotEmpty', {
          args: { property: 'file' },
        }),
      );
    }

    const result = await this.fileService.upload(data, file);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //----------------------------------
  @ApiOperation({ summary: 'Upload New File For Admin' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: Object.values(FileTypes),
        },
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['type', 'file'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'File has been saved successfully!',
    type: FileResponseDto,
  })
  @UseGuards(AdminGuard)
  @Post('admin/upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', multerOptions))
  async uploadAdminScope(
    @Body() data: CreateFileDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException(
        this.i18nService.t('validation.IsNotEmpty', {
          args: { property: 'file' },
        }),
      );
    }

    const result = await this.fileService.upload(data, file);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({
    summary: 'Upload Image For Test-case Items Or Test-case Contents',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['file'],
    },
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize:
          (Dotenv.instance.env.TEXT_EDITOR_FILE_UPLOAD_MAX_SIZE_KILOBYTE
            ? Dotenv.instance.env.TEXT_EDITOR_FILE_UPLOAD_MAX_SIZE_KILOBYTE
            : 1024) * 1024,
      },
    }),
  )
  @Post('upload-image')
  async handleImageUpload(@UploadedFile() file: Express.Multer.File) {
    const result = await this.fileService.handleImageUpload(file);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({
    summary: 'Upload Image For Test-case Items Or Test-case Contents',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['file'],
    },
  })
  @UseGuards(AdminGuard)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize:
          (Dotenv.instance.env.TEXT_EDITOR_FILE_UPLOAD_MAX_SIZE_KILOBYTE
            ? Dotenv.instance.env.TEXT_EDITOR_FILE_UPLOAD_MAX_SIZE_KILOBYTE
            : 1024) * 1024,
      },
    }),
  )
  @Post('admin/upload-image')
  async handleImageUploadAdmin(@UploadedFile() file: Express.Multer.File) {
    const result = await this.fileService.handleImageUpload(file);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //----------------------------------
  @ApiOperation({
    summary: 'Download a file by attachment path or referenceId',
  })
  @ApiParam({
    name: 'path',
    description: 'Upload attachment path or referenceId',
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, ActionEnum.Download)
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Get('download/:path(.+)')
  async download(@Param('path') path: string, @Res() res: Response) {
    return this.sendFile(path, res);
  }

  @UseGuards(AdminGuard)
  @Get('admin/download/:path(.+)')
  @ApiOperation({ summary: 'Download a file as an admin' })
  @ApiParam({
    name: 'path',
    description: 'Upload attachment path or referenceId',
  })
  async downloadAdmin(@Param('path') path: string, @Res() res: Response) {
    return this.sendFile(path, res);
  }

  private async sendFile(path: string, res: Response) {
    const file = await this.fileService.download(path);
    res.download(file.filePath, file.originalFilename, {
      headers: { 'Content-Type': file.contentType },
      dotfiles: 'allow',
    });
  }
}
