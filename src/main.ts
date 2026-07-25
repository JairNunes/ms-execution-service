import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { WinstonModule } from 'nest-winston';
import { AppModule } from './app.module';
import { winstonConfig } from './shared/logging/winston.config';
import { CORRELATION_HEADER } from './shared/logging/correlation-id';
import { AllExceptionsFilter } from './shared/http/error.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: WinstonModule.createLogger(winstonConfig),
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const swagger = new DocumentBuilder()
    .setTitle('Execution Service — Fase 4')
    .setDescription(
      'Microsserviço participante do Saga da oficina mecânica (fila de execução / produção). ' +
        'Banco NoSQL (MongoDB). Consome execution.start.requested / execution.cancel.requested; ' +
        'publica execution.started / execution.completed / execution.failed. ' +
        'Correlation ID via header `' +
        CORRELATION_HEADER +
        '`.',
    )
    .setVersion('1.0')
    .build();

  const document = SwaggerModule.createDocument(app, swagger);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`Execution Service listening on http://0.0.0.0:${port}`);
}

bootstrap();
