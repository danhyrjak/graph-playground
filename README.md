# Entra Admin Consent / MS Graph Playground

A throwaway prototype in two parts:

1. **Admin consent flow:** a small web app that lets an admin of another tenant grant a multi tenant Entra app registration access to their Microsoft Graph data. The flow is button → Entra admin consent → back to `/callback` with the tenant ID.
2. **Graph playground:** once a tenant has consented, query its Graph data as the app, either from VS Code with [graph.http](./graph.http) and the [REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client) extension, or from the terminal with [token.js](./token.js).

Needs Node 26 (see [.nvmrc](./.nvmrc)). There are no dependencies to install.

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

Open [graph.http](./graph.http) and click **Send Request** on "Get token", then on any other request. Get a new token when it expires, after about an hour.

To try nested groups and distribution lists, use [groups.http](./groups.http) in the same way. It creates and deletes groups, so it needs `Group.ReadWrite.All`.

> **Warning:** REST Client saves sent requests, including the client secret, in `~/.rest-client/history.json`. Run `npm run clear-history` to wipe it. The file is shared by all your VS Code projects, so this clears the history for all of them.

### From the terminal

```bash
npm run -s token                      # print an access token
npm run -s users                      # list users (needs User.Read.All)
npm run -s token -- '/groups?$top=5'  # call any other Graph path (this one needs Group.Read.All)
```
