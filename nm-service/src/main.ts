import { ClassSerializerInterceptor } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';

process.env.TZ = 'Asia/Tehran';

import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { useContainer } from 'class-validator';
import cookieParser from 'cookie-parser';
import expressBasicAuth from 'express-basic-auth';
import { I18nValidationPipe } from 'nestjs-i18n';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/global-exception.filter';
import { ConfigValidator } from './config/config-validator';
import { Dotenv } from './config/dotenv';
import { LoggerService } from './logger/logger.service';
import { Vault } from './vault/vault';

async function bootstrap() {
  ConfigValidator.validate();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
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

  app.setGlobalPrefix('notification-management/api/v1');

  const loggerClient = app.get(LoggerService);
  app.useGlobalPipes(
    new I18nValidationPipe({
      transform: true,
      whitelist: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalFilters(new GlobalHttpExceptionFilter(loggerClient));

  useContainer(app.select(AppModule), { fallbackOnErrors: true });

  app.use(
    '/doc',
    expressBasicAuth({
      challenge: true,
      users: {
        [Dotenv.instance.env.SWAGGER_USERNAME]:
          Dotenv.instance.env.SWAGGER_PASSWORD,
      },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Notification Management App')
    .setDescription('API description for Notification Management application')
    .setVersion('1.0')
    .addBearerAuth(
      {
        description: `admin access token`,
        name: 'Authorization',
        bearerFormat: 'Bearer',
        scheme: 'Bearer',
        type: 'http',
        in: 'header',
      },
      'adminAccessToken',
    )
    .addBearerAuth(
      {
        description: `access token`,
        name: 'Authorization',
        bearerFormat: 'Bearer',
        scheme: 'Bearer',
        type: 'http',
        in: 'header',
      },
      'accessToken',
    )
    .addBearerAuth(
      {
        description: `idp token`,
        name: 'Authorization',
        bearerFormat: 'Bearer',
        scheme: 'Bearer',
        type: 'http',
        in: 'header',
      },
      'idp-token',
    )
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
