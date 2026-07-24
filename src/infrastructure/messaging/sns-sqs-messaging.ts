import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { MessageEnvelope } from '@/shared/messaging/contracts';
import {
  MessageConsumer,
  MessageHandler,
  MessagePublisher,
} from '@/shared/messaging/messaging.ports';
import { runWithCorrelation } from '@/shared/logging/correlation-id';

/**
 * Adapter de produção: publica em SNS, consome de SQS por long-poll e roteia por `type`.
 * LocalStack expõe as mesmas APIs (AWS_ENDPOINT_URL).
 */
@Injectable()
export class SnsSqsMessaging
  implements MessagePublisher, MessageConsumer, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(SnsSqsMessaging.name);
  private readonly sns: SNSClient;
  private readonly sqs: SQSClient;
  private readonly topicArn: string;
  private readonly queueUrl: string;
  private readonly handlers = new Map<string, MessageHandler[]>();
  private running = false;

  constructor(private readonly config: ConfigService) {
    const region = this.config.get<string>('AWS_REGION', 'us-east-1');
    const endpoint = this.config.get<string>('AWS_ENDPOINT_URL') || undefined;
    this.sns = new SNSClient({ region, endpoint });
    this.sqs = new SQSClient({ region, endpoint });
    this.topicArn = this.config.get<string>('EXECUTION_EVENTS_TOPIC_ARN', '');
    this.queueUrl = this.config.get<string>('EXECUTION_COMMANDS_QUEUE_URL', '');
  }

  subscribe(type: string, handler: MessageHandler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
  }

  async publish<T>(envelope: MessageEnvelope<T>): Promise<void> {
    await this.sns.send(
      new PublishCommand({
        TopicArn: this.topicArn,
        Message: JSON.stringify(envelope),
        MessageAttributes: {
          type: { DataType: 'String', StringValue: envelope.type },
          sagaId: { DataType: 'String', StringValue: envelope.sagaId },
        },
      }),
    );
    this.logger.log(
      `published ${envelope.type} saga=${envelope.sagaId} corr=${envelope.correlationId}`,
    );
  }

  async onModuleInit(): Promise<void> {
    await this.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }

  async start(): Promise<void> {
    if (this.running || !this.queueUrl) return;
    this.running = true;
    void this.poll();
  }

  async stop(): Promise<void> {
    this.running = false;
  }

  private async poll(): Promise<void> {
    while (this.running) {
      try {
        const res = await this.sqs.send(
          new ReceiveMessageCommand({
            QueueUrl: this.queueUrl,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: 10,
          }),
        );
        for (const msg of res.Messages ?? []) {
          await this.handleRaw(msg.Body);
          if (msg.ReceiptHandle) {
            await this.sqs.send(
              new DeleteMessageCommand({
                QueueUrl: this.queueUrl,
                ReceiptHandle: msg.ReceiptHandle,
              }),
            );
          }
        }
      } catch (err) {
        this.logger.error(
          `poll error: ${(err as Error).message}`,
          (err as Error).stack,
        );
      }
    }
  }

  private async handleRaw(body: string | undefined): Promise<void> {
    if (!body) return;
    // SNS→SQS entrega o envelope encapsulado em { Message: "..." }
    let raw = body;
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed.Message === 'string') raw = parsed.Message;
    } catch {
      // corpo já é o envelope cru
    }
    const envelope = JSON.parse(raw) as MessageEnvelope;
    const handlers = this.handlers.get(envelope.type) ?? [];
    await runWithCorrelation(
      envelope.correlationId,
      async (): Promise<void> => {
        for (const handler of handlers) {
          await handler(envelope);
        }
      },
    );
  }
}
