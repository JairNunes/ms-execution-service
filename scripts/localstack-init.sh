#!/bin/bash
# Provisiona o topic de eventos e a fila de comandos do Execution no LocalStack.
set -e
ENDPOINT="http://localhost:4566"

awslocal sns create-topic --name execution-events
awslocal sqs create-queue --queue-name execution-commands

# Assina a fila de comandos ao topic de comandos do orquestrador (o OS Service cria esse topic).
awslocal sns create-topic --name execution-commands-topic
QUEUE_ARN=$(awslocal sqs get-queue-attributes \
  --queue-url "$ENDPOINT/000000000000/execution-commands" \
  --attribute-name QueueArn --query 'Attributes.QueueArn' --output text)
awslocal sns subscribe \
  --topic-arn arn:aws:sns:us-east-1:000000000000:execution-commands-topic \
  --protocol sqs \
  --notification-endpoint "$QUEUE_ARN" \
  --attributes RawMessageDelivery=true

echo "LocalStack: SNS/SQS do Execution provisionados."
