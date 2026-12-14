import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { useContainer } from 'class-validator';
import * as cookieParser from 'cookie-parser';
import * as basicAuth from 'express-basic-auth';
import { I18nValidationPipe } from 'nestjs-i18n';
import { join } from 'path';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/global-exception.filter';
import { Dotenv } from './config/dotenv';
import { LoggerService } from './logger/logger.service';
import { Vault } from './vault/vault';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // The files mount also contains private attachments. Only editor images are public.
  app.useStaticAssets(join(process.cwd(), 'files/test-case/images'), {
    prefix: '/sampa/files/test-case/images',
  });

  app.use(cookieParser());

  const TRUSTED_FRONTEND_URLS = await Vault.instance.get(
    'TRUSTED_FRONTEND_URLS',
    'share',
  );

  app.enableCors({
    origin: TRUSTED_FRONTEND_URLS.split(','),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    credentials: true,
  });

  app.setGlobalPrefix('sampa/api/v1', {
    exclude: ['sampa/files/test-case/(.*)'],
  });

  const loggerClient = app.get(LoggerService);
  app.useGlobalPipes(
    new I18nValidationPipe({
      transform: true,
      whitelist: true,
    }),
  );
  app.useGlobalFilters(new GlobalHttpExceptionFilter(loggerClient));

  useContainer(app.select(AppModule), { fallbackOnErrors: true });

  app.use(
    '/doc',
    basicAuth({
      challenge: true,
      users: {
        [Dotenv.instance.env.SWAGGER_USERNAME]:
          Dotenv.instance.env.SWAGGER_PASSWORD,
      },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Sampa App')
    .setDescription('API description for SAMPA application')
    .setVersion('1.0')
    .build();

  const document = SwaggerModule.createDocument(app as any, config, {
    autoTagControllers: false,
  });
  SwaggerModule.setup('doc', app as any, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  await app.listen(Dotenv.instance.env.APPLICATION_PORT);
  console.log(` listening on ${Dotenv.instance.env.APPLICATION_PORT}`);
}
bootstrap();
