# Things to check

Tests to run before we rely on [finding-mailboxes.md](./finding-mailboxes.md) and [limiting-mail-access.md](./limiting-mail-access.md), or publish their customer wording. Both are based on Microsoft's documentation and have not been tested against a tenant.

## Finding mailboxes

Use the "Mailboxes" requests in [graph.http](../graph.http).

- [ ] The Exchange Online plan list includes a licensed user and leaves out the user with no mailbox.
- [ ] The possible shared mailboxes list includes the shared mailbox.
- [ ] The mailbox type check returns `user` for a licensed user and `shared` for the shared mailbox.
- [ ] The mailbox type check returns an error for the user with no mailbox. Note the status and error code, so we can tell this apart from a permissions error.
- [ ] `User.ReadBasic.All` with `MailboxSettings.Read`, and no `User.Read.All`, is enough to list users and check their mailbox types.

## Limiting mail access

Use an app with no `Mail.*` permissions in Entra, and follow the [setup steps](./limiting-mail-access.md#setup-steps). Allow up to 2 hours for changes to apply. Exchange's test command skips this delay, so test with real Graph requests too.

- [ ] The setup script runs from start to finish.
- [ ] Graph accepts a token when mail access is granted only in Exchange.
- [ ] Reading email works for a mailbox in the group, and is refused for one outside it.
- [ ] Sending email works from a mailbox in the group, and is refused from one outside it.
- [ ] Removing a mailbox from the group removes access. Note how long it takes.
- [ ] The same app can still use `User.Read.All` and `MailboxSettings.Read` across the whole tenant.

## Routing incoming email

Do these early, as the results could change the design.

- [ ] With `Mail.Read` granted only in Exchange, we can create a new mail subscription, receive notifications and renew it.
- [ ] Notifications stop when the mailbox is removed from the group.
- [ ] Find out whether `Mail.ReadBasic.All` is enough for notifications, or whether we need `Mail.Read`. Microsoft's pages disagree.
- [ ] If notifications don't work, a delta query does work with limited access.

## Decisions

- [ ] Can routing work from sender, recipient and subject alone, or does it need the body or attachments? This decides between `Mail.ReadBasic.All` and `Mail.Read`.
- [ ] Will we offer both tenant-wide and limited access? If so, we need two app registrations.

## Before publishing the customer wording

- [ ] The relevant tests above have passed.
- [ ] The wording matches the permissions the live app asks for.

## Only if we automate the setup with Graph (beta)

- [ ] Graph can assign an `Application Mail.*` role to the app.
- [ ] Find out whether `New-ServicePrincipal` must be run in Exchange first.
