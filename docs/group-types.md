# Microsoft 365 group types

What each type of group is for, what it can contain, and how it behaves with Graph, mail routing and [limited mail access](./limiting-mail-access.md).

Checked against Microsoft's documentation on 31 December 2026, and not yet tested against a tenant. Points marked **Not confirmed** are our reading, or gaps in the documentation.

## Summary

| | Security | Distribution | Mail-enabled security | Microsoft 365 |
|---|---|---|---|---|
| **Purpose** | Give access | Send email to many people | Both | Shared workspace for a team |
| **Has an email address** | No | Yes | Yes | Yes |
| **Has its own mailbox** | No | No | No | Yes |
| **Can be given access to things** | Yes | No | Yes | Yes |
| **Can contain** | Users, devices, service principals, contacts, security groups | Mailboxes, mail users, mail contacts, distribution and mail-enabled security groups | Same as distribution | Users only, including guests |
| **Nesting** | Yes | Yes, in Exchange | Yes, in Exchange | No |
| **Managed with Graph** | Yes | Read only | Read only | Yes |
| **Works as a scope for limited mail access (RBAC for Applications)** | No | Yes | Yes | Yes |

Sources: [Graph groups overview](https://learn.microsoft.com/en-us/graph/api/resources/groups-overview?view=graph-rest-1.0), [compare groups](https://learn.microsoft.com/en-us/microsoft-365/admin/create-groups/compare-groups), [distribution group members](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/add-distributiongroupmember), [RBAC for Applications](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).

**Which to use:**

- To give people access to something, use a **security** group.
- To email a list of people, use a **distribution** group.
- To do both with one list, or to choose mailboxes for our app, use a **mail-enabled security** group.
- To give a team a shared inbox, files and possibly Teams, use a **Microsoft 365** group.
- To have an address that our app reads and routes, use a **shared mailbox**. This is not a group. See [why not a Microsoft 365 group](#can-our-app-read-the-group-mailbox).

## Security groups

A list of who can access something, such as a SharePoint site or an app. It has no email address.

- **Licences don't decide who can be a member.** We found no licence requirement for normal membership. A group contains user *accounts*, whether or not they have a mailbox.
- **Shared mailboxes can be added** because each has a user account behind it, with [sign-in blocked by default](https://learn.microsoft.com/en-us/microsoft-365/admin/email/create-a-shared-mailbox). They usually need no licence. **Not confirmed:** Microsoft doesn't describe this case directly, so test it with [groups.http](../groups.http).
- **Nesting has limits.** Being in a nested group doesn't always give the same access. Microsoft [doesn't support](https://learn.microsoft.com/en-us/entra/fundamentals/how-to-manage-groups) nested groups for assigning apps or licences, for example.

**Example:** "Finance staff" contains Alice, Bob and the nested group "Finance contractors", and has access to the Finance SharePoint site.

## Distribution groups

Also called distribution lists: they are the same thing. Email sent to the group's address is delivered to each member. The group keeps no copy and can't be given access to anything.

### Does it hold email addresses or users?

**It holds recipients, not email addresses.** A recipient is an object in Exchange, such as a user mailbox, shared mailbox, mail contact or another group. Microsoft says a member can be [any mail-enabled recipient](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/add-distributiongroupmember) in the organisation.

- **Aliases:** if Alice has the alias `sales@contoso.com` and you add that address, the member is Alice's mailbox, not the alias. **Not confirmed:** Microsoft lists "email address" as a way to identify the member, but doesn't mention aliases specifically.
- **External people** need a [mail contact](https://learn.microsoft.com/en-us/exchange/recipients-in-exchange-online/manage-mail-contacts) first, which is then added to the group. You can't add a bare external address.
- **Users without a mailbox or other mail setup**, and Microsoft 365 groups, [can't be added](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/add-distributiongroupmember).

**Example:** `all-staff@contoso.com` contains every employee's mailbox, plus a mail contact for the external accountant.

### Does it work with limiting-mail-access.md?

**Yes, with the recommended method, but not with the older one:**

| Method | Distribution group | Mail-enabled security group | Microsoft 365 group | Nested members |
|---|---|---|---|---|
| [RBAC for Applications](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac) (recommended) | Yes | Yes | Yes | Not counted |
| [Application Access Policies](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-applicationaccesspolicy) (legacy) | No | Yes | No | Counted |

We still recommend a mail-enabled security group, as the [setup steps](./limiting-mail-access.md#setup-steps) use. It works with both methods, and makes it clear that the group controls access.

Ordinary security groups don't work as a scope, because Exchange [only recognises its own groups](https://learn.microsoft.com/en-us/powershell/exchange/recipientfilter-properties).

## Mail-enabled security groups

**This is a security group and a distribution group in one.** It has a single list of members, which you can both email and give access to.

| You want to | Security | Distribution | Mail-enabled security |
|---|---|---|---|
| Give the group access to a SharePoint site | Yes | No | Yes |
| Email everyone at `finance@contoso.com` | No | Yes | Yes |
| Add a laptop (device) | Yes | No | No |
| Fill the group automatically from user details | Yes | No | No |
| Add members with Graph | Yes | No | No |

**Example:** the finance team needs access to the Finance site, and people need to email the whole team.

- *With separate groups*, you create a security group for the site and a distribution group for `finance@contoso.com`. When Carol joins, you must add her to both.
- *With a mail-enabled security group*, you create one group, `finance@contoso.com`, and give it access to the site. When Carol joins, you add her once.

Things to know:

- **It is managed in Exchange**, not Entra or Graph. In PowerShell, use `New-DistributionGroup -Type Security`.
- **It has no mailbox.** As with a distribution group, each member gets their own copy.
- **Some members only get the email.** Mail contacts and distribution groups inside it [don't get the access](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/add-distributiongroupmember).
- **Ordinary security groups [can't be nested in it](https://learn.microsoft.com/en-us/entra/fundamentals/how-to-manage-groups).** Nest another mail-enabled security group instead.
- **Choose the type at the start.** We found no documented way to turn an existing security group into a mail-enabled one.

## Microsoft 365 groups

Not new, but they are what Teams is built on. Creating one gives its members a [shared set of tools](https://learn.microsoft.com/en-us/microsoft-365/admin/create-groups/office-365-groups): a group mailbox and calendar, a SharePoint site, OneNote and Planner.

- **Every team has a Microsoft 365 group, but not every group has a team.** [Creating a team creates a group](https://learn.microsoft.com/en-us/microsoftteams/office-365-groups). A group created in Outlook or SharePoint has no team unless one is added.
- **Members can only be users**, including guests. It can't contain groups, and [can't be placed inside another group](https://learn.microsoft.com/en-us/graph/api/group-post-members?view=graph-rest-1.0).
- **Not confirmed:** whether a shared mailbox's user account can usefully be a member. Microsoft's pages don't cover it.

**Example:** "Project Phoenix" has a team, a SharePoint site for its files, and `phoenix@contoso.com` for its shared inbox.

### Can our app read the group mailbox?

**Not as a normal mailbox, and it can't get change notifications for new email.** Graph's mail requests work on mailboxes that belong to a user account, and a group mailbox doesn't. There is a separate, more limited "conversations" API.

| What we need | Works for our app? | Details |
|---|---|---|
| Read with `/users/{id}/messages` or `/mailFolders` | **No** | Returns a 404 `ErrorInvalidUser`, [according to Tony Redmond](https://office365itpros.com/2026/09/09/group-mailbox-graph-api/), a Microsoft MVP. Microsoft's pages don't say this directly |
| Read with [`/groups/{id}/conversations`](https://learn.microsoft.com/en-us/graph/api/group-list-conversations?view=graph-rest-1.0), [`/threads`](https://learn.microsoft.com/en-us/graph/api/group-list-threads?view=graph-rest-1.0) and [`/posts`](https://learn.microsoft.com/en-us/graph/api/conversationthread-list-posts?view=graph-rest-1.0) | **Yes** | Needs `Group-Conversation.Read.All` |
| [Reply](https://learn.microsoft.com/en-us/graph/api/conversationthread-reply?view=graph-rest-1.0) or [start a conversation](https://learn.microsoft.com/en-us/graph/api/group-post-conversations?view=graph-rest-1.0) | **No** | Only with a signed-in user |
| [Change notifications](https://learn.microsoft.com/en-us/graph/api/subscription-post-subscriptions?view=graph-rest-1.0) for `groups/{id}/conversations` | **No** | Only with a signed-in user, using `Group.Read.All`. They last [under three days](https://learn.microsoft.com/en-us/graph/change-notifications-overview) before needing renewal |

So our app would have to check for new conversations regularly, and couldn't reply from the group.

**Don't confuse this with using the group as a scope.** A Microsoft 365 group works with RBAC for Applications as a list of its *members'* mailboxes. That doesn't give access to the group's own mailbox. The conversations permissions are also [not among the Exchange roles](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac), so they can't be limited to chosen groups that way.

### Do mail flow rules work?

**Yes, with the right condition.** Mail flow rules are also called transport rules. From Microsoft's [list of conditions](https://learn.microsoft.com/en-us/exchange/security-and-compliance/mail-flow-rules/conditions-and-exceptions):

| Condition | Use with a Microsoft 365 group |
|---|---|
| The recipient is | Doesn't accept groups |
| The To box contains, or the To or Cc box contains | **Use this to match email sent to the group's address.** It misses email where the group is in Bcc |
| The recipient is a member of | Accepts the group, but matches email to its *members*, not just to the group's address |

- The Exchange admin centre's picker doesn't list Microsoft 365 groups. Type the address and select **Check names**.
- Changes to group membership can take about 3 hours to reach the rules.
- Microsoft says rule actions that redirect or copy email [can't target a distribution group](https://learn.microsoft.com/en-us/exchange/security-and-compliance/mail-flow-rules/mail-flow-rule-actions). Send it to a mailbox instead.

### Does journaling work?

**Not confirmed for a rule aimed at one Microsoft 365 group.** Microsoft [lists what a journal rule can target](https://learn.microsoft.com/en-us/exchange/security-and-compliance/journaling/journaling): a mailbox, distribution group, dynamic distribution group, mail user or contact. Microsoft 365 groups aren't on the list, but aren't ruled out either.

- **A rule covering all messages** should include email sent to the group, as it has no recipient filter. This is our reading, so test it.
- **A rule for a distribution group** journals everything its *members* send and receive, not just email sent to the group.
- **Journal reports can't go to an Exchange Online mailbox.** They need an on-premises or third-party archive.

If we only need email sent to one group, a mail flow rule is a better fit than journaling.

## Other types and variations

- **Dynamic distribution groups** have no fixed members. Exchange works them out from rules, such as "department is Sales", and [refreshes them at least every 24 hours](https://learn.microsoft.com/en-us/exchange/recipients-in-exchange-online/manage-dynamic-distribution-groups/manage-dynamic-distribution-groups). They aren't in Entra, so **Graph can't see them at all**.
- **Dynamic membership groups** are security or Microsoft 365 groups that Entra fills automatically from user or device details. For users, they need [Entra ID P1](https://learn.microsoft.com/en-us/entra/identity/users/groups-dynamic-membership). You can't add or remove members by hand. Despite the similar name, they are separate from dynamic distribution groups.
- **Role-assignable groups** can be given Entra admin roles. They [can't contain other groups](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/groups-concept), and `Group.ReadWrite.All` isn't enough to change their members.
- **Groups synced from on-premises Active Directory** should be changed on-premises. Entra [doesn't support adding groups to them](https://learn.microsoft.com/en-us/entra/fundamentals/how-to-manage-groups).
- **Shared mailboxes are not groups**, although they are often used in a similar way. A shared mailbox stores its email once, several people can open it, and Graph can read it like any user's mailbox.

## Telling them apart in Graph

[Microsoft's property values](https://learn.microsoft.com/en-us/graph/api/resources/groups-overview?view=graph-rest-1.0) for each type:

| Type | `groupTypes` | `mailEnabled` | `securityEnabled` |
|---|---|---|---|
| Security | `[]` | `false` | `true` |
| Distribution | `[]` | `true` | `false` |
| Mail-enabled security | `[]` | `true` | `true` |
| Microsoft 365 | `["Unified"]` | `true` | `true` or `false` |

Groups with dynamic membership also have `DynamicMembership` in `groupTypes`.

## What this means for mail routing

- **To route email sent to an address**, that address should be a user or shared mailbox. The app can then read it and get notifications.
- **If a customer's address is a distribution group**, there is no mailbox to read. We could read a member's copy, or the customer could add a shared mailbox as a member.
- **If it is a Microsoft 365 group**, the customer could use a mail flow rule to copy its email to a shared mailbox.
- **To choose which mailboxes the app can use**, add each one directly to a mail-enabled security group. Nested members don't count.
