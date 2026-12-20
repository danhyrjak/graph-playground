# Finding mailboxes with Microsoft Graph

To list the mailboxes in a Microsoft 365 tenant, we need to find two kinds:

- **User mailboxes**, which belong to people with an Exchange Online licence.
- **Shared mailboxes**, such as `info@` or `support@`, which usually have no licence.

Microsoft Graph has no single "list all mailboxes" request, so we use two lists and a check.

## Permissions needed

| Permission | What we use it for |
|---|---|
| `User.Read.All` | Finding licensed users, and accounts that could be shared mailboxes |
| `MailboxSettings.Read` | Confirming whether an account has a mailbox, and which type |

Both are read-only application permissions, and an administrator of the tenant must consent to them. With these two permissions alone, the app can't read or send emails.

### Out of scope: reading and sending email

This document only covers finding mailboxes. Routing incoming email is likely to need `Mail.ReadBasic.All` or `Mail.Read`, and sending email is likely to need `Mail.Send`. Those permissions need their own explanation and customer wording.

## Why `User.ReadBasic.All` is not enough

`User.ReadBasic.All` only covers a basic profile: name, email address, user principal name, ID, photo and security identifier. An email address doesn't prove that an account has a mailbox, and the details that help us tell are not included:

| What we need to know | `User.ReadBasic.All` | `User.Read.All` | `MailboxSettings.Read` |
|---|---|---|---|
| Name and email address | Yes | Yes | No |
| Whether the user has an Exchange Online plan | No | Yes | No |
| Whether sign-in is blocked | No | Yes | No |
| Mailbox type (user, shared, room and so on) | No | No | Yes |

### Lower-permission alternative

`User.ReadBasic.All` can work when combined with `MailboxSettings.Read`. We would list every user, then check the mailbox type of each one. This avoids `User.Read.All`, but needs a check for every account in the tenant instead of a shortlist, so it is slower in large tenants.

## The requests

These are in the "Mailboxes" group in [graph.http](../graph.http).

### 1. List users with an Exchange Online plan

**Permission:** `User.Read.All`

Lists users with an active Exchange Online Plan 1, Plan 2 or Kiosk plan. We check the Exchange plan rather than the overall licence because not every Microsoft 365 licence includes Exchange, and it can be switched off within one that does.

Less common plans, such as Exchange Online Essentials and the US government versions, have different IDs and would need adding to the filter.

### 2. List possible shared mailboxes

**Permission:** `User.Read.All`

Lists accounts that have an email address but are blocked from signing in. Microsoft blocks sign-in on new shared mailboxes by default, so this gives a useful shortlist.

It is only a shortlist:

- It can include accounts that are not shared mailboxes, such as people who have left, or meeting rooms. Request 3 filters these out.
- It misses any shared mailbox where sign-in has been allowed. Checking every account with request 3 would find these.

### 3. Check the mailbox type

**Permission:** `MailboxSettings.Read`

Returns the mailbox type for one account: `user`, `shared`, `room`, `equipment`, `linked` or `others`. An account without a mailbox returns an error.

Graph can't list or filter by this value, so it needs one check per account. Up to 20 checks can be sent together in a batch.

Some shared mailboxes also have a licence, for example to store more than 50 GB, so they can appear in list 1 as well. Running this check on both lists sorts them correctly.

## Wording for customer documentation

> **Why we ask for these permissions**
>
> To find the mailboxes in your organisation, we use two read-only permissions:
>
> - **Read all users' full profiles** (`User.Read.All`) lets us see which users have an Exchange Online plan, and which accounts may be shared mailboxes. The basic profile permission (`User.ReadBasic.All`) doesn't include this information.
> - **Read all user mailbox settings** (`MailboxSettings.Read`) lets us confirm whether an account has a mailbox, and whether it is a user or shared mailbox.
>
> With these two permissions alone, we can't read or send emails, or change anything in your Microsoft 365 account. Any permissions we need for handling email are separate, and are explained separately.
>
> These two permissions do technically cover more than we use: full profiles include details such as job title and phone number, and mailbox settings include automatic replies, time zone and working hours.

## Microsoft references

- [Permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference)
- [Properties available with `User.ReadBasic.All`](https://learn.microsoft.com/en-us/graph/api/resources/users?view=graph-rest-1.0)
- [Mailbox settings and mailbox types](https://learn.microsoft.com/en-us/graph/api/resources/mailboxsettings?view=graph-rest-1.0)
- [Filters that need advanced query parameters](https://learn.microsoft.com/en-us/graph/aad-advanced-queries)
- [Shared mailbox sign-in and licensing](https://learn.microsoft.com/en-us/microsoft-365/admin/email/create-a-shared-mailbox)
- [Exchange plan IDs](https://learn.microsoft.com/en-us/entra/identity/users/licensing-service-plan-reference)
