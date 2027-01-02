# Entra Admin Consent / MS Graph Playground

A throwaway prototype in two parts:

1. **Admin consent flow:** a small web app that lets an admin of another tenant grant a multi tenant Entra app registration access to their Microsoft Graph data. The flow is button → Entra admin consent → back to `/callback` with the tenant ID.
2. **Graph playground:** once a tenant has consented, query its Graph data as the app, either from VS Code with the [.http files](#from-vs-code) and the [REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client) extension, or from the terminal with [token.js](./token.js).

Needs Node 26 (see [.nvmrc](./.nvmrc)). Only the [event hub reader](#read-change-notifications) has a dependency: run `npm install` before using it.

## 1. Admin consent flow

### Create the app registration

1. In the Entra admin center, go to **App registrations → New registration**.
2. Supported account types: **multiple organizations** (multitenant).
3. Redirect URI: platform **Web**, `http://localhost:3000/callback`.
4. Under **API permissions → Microsoft Graph → Application permissions**, add what you need. Don't click "Grant admin consent" there, as that is what this flow tests.

### Run it

```bash
cp .env.example .env   # then set CLIENT_ID
nvm use
npm start
```

Open http://localhost:3000 and sign in as an admin of the tenant you want to connect. Every Entra response is logged to the console, and the success page shows the tenant ID.

To retest from scratch, delete the app under **Enterprise applications** in the consenting tenant.

## 2. Graph playground

### Add the credentials

In `.env`, set:

- `CLIENT_SECRET`: in the app registration, go to **Certificates & secrets → New client secret** and copy the **Value**, not the Secret ID.
- `TENANT_ID`: the tenant ID from the success page.

### From VS Code

| File | What it does |
|---|---|
| [graph.http](./graph.http) | Lists users, groups and tenant details, finds user and shared mailboxes, reads messages, and creates, renews and deletes change notification subscriptions |
| [groups.http](./groups.http) | Creates security groups, adds user and shared mailboxes, nests one group in another, and compares direct and nested members. Also reads distribution groups, which Graph can't edit, and monitors membership changes across all groups |

1. Fill in the settings for that file in `.env`. [.env.example](./.env.example) explains each one.
2. Open the file and click **Send Request** on "Get token", then on any other request. Each file needs its own token, which expires after about an hour.

Most requests in `graph.http` name the permission they need. `groups.http` needs `Group.ReadWrite.All` and `User.Read.All`.

> **Warning:** `groups.http` changes the tenant, and `Group.ReadWrite.All` lets the app change or delete almost any security or Microsoft 365 group. Use a test tenant.

> **Warning:** REST Client saves sent requests, including the client secret, in `~/.rest-client/history.json`. Run `npm run clear-history` to wipe it. The file is shared by all your VS Code projects, so this clears the history for all of them.

### From the terminal

```bash
npm run -s token                      # print an access token
npm run -s users                      # list users (needs User.Read.All)
npm run -s token -- '/groups?$top=5'  # call any other Graph path (this one needs Group.Read.All)
```

### Read change notifications

[events.js](./events.js) prints the change notifications that Graph sends to an Azure Event Hub, including which members were added or removed.

1. On the event hub, give the **Microsoft Graph Change Tracking** service principal the **Azure Event Hubs Data Sender** role. See [Microsoft's guide](https://learn.microsoft.com/en-us/graph/change-notifications-delivery-event-hubs).
2. Give your own account the **Azure Event Hubs Data Receiver** role on the event hub, and sign in with `az login`. Being an Owner of the subscription isn't enough. No SAS key is needed.
3. Add a consumer group called `graph-playground` to the event hub.
4. In `.env`, set `NOTIFICATION_URL` in the `EventHub:` format.
5. Start the reader, then create a subscription and make some changes with [groups.http](./groups.http):

```bash
npm install
npm run events             # new events only
npm run events -- --all    # start with the events still held in the hub
```

Graph sends a test event starting "Validation:" when you create a subscription. You don't need to reply to it.

## Docs

Notes from Microsoft's documentation. They have not been tested against a tenant yet.

| Doc | What it covers |
|---|---|
| [Finding mailboxes](./docs/finding-mailboxes.md) | Listing user and shared mailboxes, and the permissions needed |
| [Limiting mail access](./docs/limiting-mail-access.md) | Letting a customer choose which mailboxes the app can use |
| [Group types](./docs/group-types.md) | How security, distribution, mail-enabled security and Microsoft 365 groups differ, and which work with Graph and mail routing |
| [Things to check](./docs/things-to-check.md) | Tests to run before relying on the other docs |
