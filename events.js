// THROWAWAY PROTOTYPE: prints Graph change notifications as they arrive in an Azure Event Hub.
// Signs in with the Azure CLI, so run az login first.
// npm run events             prints new events until Ctrl+C
// npm run events -- --all    starts with the events still held in the hub
const { AzureCliCredential } = require('@azure/identity');
const { EventHubConsumerClient, earliestEventPosition, latestEventPosition } = require('@azure/event-hubs');

const { NOTIFICATION_URL = '' } = process.env;
const CONSUMER_GROUP = 'graph-playground';

function fail(message) {
  console.error(message);
  process.exit(1);
}

// One line per membership change, so the group and member IDs are easy to spot.
function summarise({ changeType, resource, resourceData }) {
  const lines = [`${changeType}  ${resource}`];
  for (const member of resourceData?.['members@delta'] ?? []) {
    lines.push(`  ${'@removed' in member ? 'removed' : 'added  '}  ${member.id}`);
  }
  return lines.join('\n');
}

function printEvent(event, partitionId) {
  const body = Buffer.isBuffer(event.body) ? event.body.toString() : event.body;
  console.log(`\n=== Queued ${event.enqueuedTimeUtc.toISOString()}, read ${new Date().toISOString()}, partition ${partitionId}`);
  try {
    const payload = typeof body === 'string' ? JSON.parse(body) : body;
    for (const notification of payload.value) console.log(summarise(notification));
    console.log(JSON.stringify(payload, null, 2));
  } catch {
    console.log('Not a Graph notification:', body);
  }
}

async function main() {
  // The same URL tells Graph where to send events, so it has everything needed to read them.
  const match = /^EventHub:https:\/\/([^/]+)\/eventhubname\/([^/?]+)\?tenantId=([^&]+)$/i.exec(NOTIFICATION_URL);
  if (!match) fail('NOTIFICATION_URL in .env must be an Event Hubs URL. See .env.example');
  const [, host, hubName, tenantId] = match;
  const all = process.argv.includes('--all');

  const client = new EventHubConsumerClient(
    CONSUMER_GROUP, host, hubName, new AzureCliCredential({ tenantId }));

  // Fails here if the settings are wrong, rather than retrying forever in subscribe.
  const { name, partitionIds } = await client.getEventHubProperties();

  const subscription = client.subscribe({
    processEvents: async (events, { partitionId }) => {
      for (const event of events) printEvent(event, partitionId);
    },
    processError: async (err, { partitionId }) => {
      console.error(`Error on partition ${partitionId || '-'}: ${err.message}`);
    },
  }, { startPosition: all ? earliestEventPosition : latestEventPosition });

  console.log(`Reading ${all ? 'all' : 'new'} events from ${name} (${partitionIds.length} partitions). Ctrl+C to stop.`);

  process.once('SIGINT', async () => {
    await subscription.close();
    await client.close();
  });
}

main().catch((err) => fail(`Could not read the event hub: ${err.message}`));
