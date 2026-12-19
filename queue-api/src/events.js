import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";

export function createPublisher(cfg) {
  const client = new SQSClient({ region: cfg.awsRegion, endpoint: cfg.sqsEndpoint });
  return async function publish(type, ticket) {
    const body = {
      type,
      ticket_id: String(ticket.id),
      ticket_number: ticket.ticket_number,
      poli: ticket.poli,
      patient_name: ticket.patient_name,
      status: ticket.status,
      occurred_at: new Date().toISOString(),
    };
    await client.send(
      new SendMessageCommand({
        QueueUrl: cfg.sqsUrl,
        MessageBody: JSON.stringify(body),
        MessageAttributes: { type: { DataType: "String", StringValue: type } },
      })
    );
    return body;
  };
}
