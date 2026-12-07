import { forwardRef, Module } from '@nestjs/common';
import { AssessmentModule } from 'src/assessment/assessment.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestCommentController } from './controllers/request-comment.controller';
import { RequestComment } from './entities/request-comment.entity';
import { RequestCommentRepository } from './repositories/request-comment.repository';
import { RequestCommentService } from './services/request-comment.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RequestComment]),
    forwardRef(() => AssessmentModule),
  ],
  controllers: [RequestCommentController],
  providers: [RequestCommentService, RequestCommentRepository],
  exports: [RequestCommentRepository, RequestCommentService],
})
export class RequestCommentsModule {}
