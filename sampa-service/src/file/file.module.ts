import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileController } from './controllers/file.controller';
import { TestCaseFilesController } from './controllers/test-case-files.controller';
import { File } from './entities/file.entity';
import { FileRepository } from './repositories/file.repository';
import { FileService } from './services/file.service';

@Module({
  imports: [TypeOrmModule.forFeature([File])],
  controllers: [FileController, TestCaseFilesController],
  providers: [FileService, FileRepository],
  exports: [FileService],
})
export class FileModule {}
