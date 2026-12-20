# Limiting which mailboxes the app can access

Routing incoming email and sending email need mail permissions. By default, these cover **every mailbox** in the customer's tenant. This document explains how a customer can limit them to chosen mailboxes.

Checked against Microsoft's documentation on 16 December 2026. Points marked **Not confirmed** are our reading, or gaps in the documentation, and need testing.

## Recommendation

- **If a customer accepts access to all mailboxes**, use normal admin consent. It is the simplest setup.
- **If a customer wants to choose the mailboxes**, use **RBAC for Applications** in Exchange Online. Don't grant the mail permissions through admin consent in that tenant.
- **Don't build on Application Access Policies.** Microsoft has replaced them and says [not to create new ones](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-applicationaccesspolicy).
- **To offer both options, use two app registrations:** one with mail permissions and one without. Microsoft doesn't require this, but it fits our consent flow best. See [Do we need a second app?](#do-we-need-a-second-app)

| | Tenant-wide consent | RBAC for Applications | Application Access Policies |
|---|---|---|---|
| Mailboxes covered | All | Only those chosen | Only those chosen |
| Where access is granted | Entra | Exchange Online | Entra, then restricted in Exchange Online |
| Customer effort | One consent screen | Consent, then Exchange setup | Consent, then Exchange setup |
| Nested groups | Not applicable | [Not supported](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac) | [Supported](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-applicationaccesspolicy) |
| Limit per tenant | Not applicable | [10,000 apps](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac) | [About 300 policies](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-applicationaccesspolicy) |
| Status | Current | Current, [out of preview](https://techcommunity.microsoft.com/t5/exchange-team-blog/announcing-public-preview-of-role-based-access-control-for/ba-p/3688228) | [Legacy](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-access-policies). Microsoft plans to announce deprecation, but has given no date |

## The mail permissions

| Permission | Microsoft's name | What it allows | Exchange role for limited access |
|---|---|---|---|
| `Mail.ReadBasic.All` | Read basic mail in all mailboxes | Reads email properties, but not the body, body preview, attachments or extended properties | `Application Mail.ReadBasic` |
| `Mail.Read` | Read mail in all mailboxes | Reads email, including the body and attachments | `Application Mail.Read` |
| `Mail.Send` | Send mail as any user | Sends email as any user | `Application Mail.Send` |

The names come from the [permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference), and the roles from the [RBAC for Applications page](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac). Microsoft confirms that application permissions for mail and mailbox settings cover [all mailboxes by default](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-access-policies).

`Mail.ReadBasic.All` is enough if routing only uses details such as sender, recipient and subject. Routing on content or attachments needs `Mail.Read`.

`MailboxSettings.Read` can also be limited, using `Application MailboxSettings.Read`. `User.Read.All` is not among the Exchange roles, so it stays tenant-wide.

## Do we need a second app?

**Not for technical reasons.** Access granted in Entra and access granted in Exchange are added together, permission by permission. Microsoft expects one app to use both, for example with [organisation-wide `Mail.Read` and scoped `Mail.Send`](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac). So one app can have tenant-wide `User.Read.All` from Entra and limited mail access from Exchange.

The rule is that **the same permission must not be granted in both places**. If `Mail.Read` is also consented in Entra, the app can read every mailbox and the Exchange limit has no effect. The same goes for a broader permission: `Mail.Read` in Entra would also override a limit on `Mail.ReadBasic`.

**The practical reason is our consent flow.** Application permissions can only be requested with `/.default`, which asks for [everything configured on the registration](https://learn.microsoft.com/en-us/entra/identity-platform/v2-admin-consent). We can't ask one customer for mail permissions and leave them out for another. The options are:

| Option | Good for | Drawback |
|---|---|---|
| **Two registrations**, one with `Mail.*` and one without | Offering both a simple and a limited setup | Two sets of credentials, and we must track which app each customer uses |
| **One registration without `Mail.*`**, with mail always granted in Exchange | Every customer choosing their mailboxes | Every customer must do the Exchange setup |

Avoid keeping `Mail.*` on the registration and asking customers to [revoke it](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/manage-application-permissions) afterwards. The app has full access until they do, and consenting again would bring it back.

The limited registration can still include `User.Read.All` and `MailboxSettings.Read` for [finding mailboxes](./finding-mailboxes.md). If `MailboxSettings.Read` is limited too, we can only check mailboxes already in the chosen group.

### What happens in the customer's tenant

- **The app still appears under Enterprise applications** without any mail permissions. Admin consent to the remaining permissions [adds it](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/create-service-principal-cross-tenant). With no permissions at all, the customer can add it using [`New-MgServicePrincipal`](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/create-service-principal-cross-tenant).
- **Our code gets a token in the same way.** The token lists only permissions granted in Entra, so it can't tell us which mailboxes we can use. Entra can issue a token [without a `roles` claim](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-client-creds-grant-flow#controlling-tokens-without-the-roles-claim) if nothing is granted there.
- **Not confirmed:** no page says outright that Graph accepts a token with no roles. It is implied, because Microsoft's migration steps remove the Entra consent and [promise no interruption](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).

## Setup steps

The customer's admin does these once. They need:

- **Privileged Role Administrator** to [consent to Graph application permissions](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/grant-admin-consent).
- **Exchange Administrator**, or membership of the Organization Management role group, to [assign the Exchange roles](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).

First, the admin consents to the registration that has **no mail permissions**. Then they run the following, replacing the app ID, names and addresses:

```powershell
# Needs the Microsoft.Graph.Applications and ExchangeOnlineManagement modules
Connect-MgGraph -Scopes "Application.Read.All"
Connect-ExchangeOnline

# 1. Find the app under Enterprise applications
$appId = "00001111-aaaa-2222-bbbb-3333cccc4444"
$sp = Get-MgServicePrincipal -Filter "appId eq '$appId'"

# 2. Create a group and add each mailbox directly (nested groups don't count)
New-DistributionGroup -Name "Mail routing mailboxes" -Type "Security"
Add-DistributionGroupMember -Identity "Mail routing mailboxes" -Member "support@contoso.com"

# 3. Create a scope that covers the group's members
$group = Get-Group "Mail routing mailboxes"
New-ManagementScope -Name "Mail routing scope" -RecipientRestrictionFilter "MemberOfGroup -eq '$($group.DistinguishedName)'"

# 4. Tell Exchange about the app (use the Enterprise applications object ID)
New-ServicePrincipal -AppId $appId -ObjectId $sp.Id -DisplayName "Mail routing app"

# 5. Grant only the roles needed, limited to the scope
New-ManagementRoleAssignment -App $sp.Id -Role "Application Mail.Read" -CustomResourceScope "Mail routing scope"
New-ManagementRoleAssignment -App $sp.Id -Role "Application Mail.Send" -CustomResourceScope "Mail routing scope"

# 6. Check one mailbox in the group, and one outside it
Test-ServicePrincipalAuthorization -Identity $sp.Id -Resource "support@contoso.com" | Format-Table
Test-ServicePrincipalAuthorization -Identity $sp.Id -Resource "someone.else@contoso.com" | Format-Table
```

`InScope` should be `True` for the first mailbox and `False` for the second. The test [ignores permissions granted in Entra](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac), so also check that no `Mail.*` permission is listed under **Enterprise applications → the app → Permissions**.

- **If Exchange asks for it**, run [`Enable-OrganizationCustomization`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/enable-organizationcustomization) once, then repeat the failed command.
- **To add a mailbox later**, add it to the group.
- **To skip step 3**, use [`-RecipientGroupScope`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-managementroleassignment) with the group in step 5. It also covers direct members only.
- **To use an administrative unit instead of a group**, use [`-RecipientAdministrativeUnitScope`](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac). Adding a group to the unit [doesn't add its members](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/administrative-units).

### Moving from an Application Access Policy

Reuse the policy's group: create the scope, the Exchange service principal and the role assignments, then remove the Entra consent, and remove the policy last. Microsoft says this [doesn't interrupt the app](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac). Add any nested group members directly first, or they will lose access.

## Automation

There is no complete, production-ready API. Graph has Exchange role endpoints in **beta** only, and Microsoft [doesn't support beta APIs in production](https://learn.microsoft.com/en-us/graph/api/resources/customappscope?view=graph-rest-beta). PowerShell covers the Exchange steps.

| Step | Graph API | PowerShell |
|---|---|---|
| Add the app to the tenant | [`POST /v1.0/servicePrincipals`](https://learn.microsoft.com/en-us/graph/api/serviceprincipal-post-serviceprincipals?view=graph-rest-1.0). Available | [`New-MgServicePrincipal`](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/create-service-principal-cross-tenant) |
| Tell Exchange about the app | None found | [`New-ServicePrincipal`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-serviceprincipal) |
| Create a scope | [`POST /beta/roleManagement/exchange/customAppScopes`](https://learn.microsoft.com/en-us/graph/api/unifiedrbacapplication-post-customappscope?view=graph-rest-beta). **Beta** | [`New-ManagementScope`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-managementscope) |
| Find the role IDs | [`GET /beta/roleManagement/exchange/roleDefinitions`](https://learn.microsoft.com/en-us/graph/api/rbacapplication-list-roledefinitions?view=graph-rest-beta). **Beta** | [`Get-ManagementRole`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/get-managementrole) |
| Assign a role | [`POST /beta/roleManagement/exchange/roleAssignments`](https://learn.microsoft.com/en-us/graph/api/rbacapplication-post-roleassignments?view=graph-rest-beta). **Beta** | [`New-ManagementRoleAssignment`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/new-managementroleassignment) |
| Remove a role | [`DELETE /beta/roleManagement/exchange/roleAssignments/{id}`](https://learn.microsoft.com/en-us/graph/api/unifiedroleassignment-delete?view=graph-rest-beta). **Beta** | [`Remove-ManagementRoleAssignment`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/remove-managementroleassignment) |
| Test access | None found | [`Test-ServicePrincipalAuthorization`](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/test-serviceprincipalauthorization) |
| Remove an Entra grant | [`DELETE /v1.0/servicePrincipals/{id}/appRoleAssignments/{id}`](https://learn.microsoft.com/en-us/graph/api/serviceprincipal-delete-approleassignments?view=graph-rest-1.0). Available | [`Remove-MgServicePrincipalAppRoleAssignedTo`](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/manage-application-permissions) |

The [Exchange Online Admin API](https://learn.microsoft.com/en-us/exchange/reference/admin-api-overview) doesn't help. It only covers organisation settings, accepted domains, group membership, mailbox delegation and folder permissions.

### Assigning a role with Graph (beta)

Creating scopes and assignments needs `RoleManagement.ReadWrite.Exchange`, either delegated or as an application permission. This example limits a role to the direct members of a group:

```http
POST https://graph.microsoft.com/beta/roleManagement/exchange/roleAssignments
Content-Type: application/json

{
  "principalId": "/ServicePrincipals/{service principal object ID}",
  "roleDefinitionId": "{role ID from roleDefinitions}",
  "directoryScopeId": "/Groups/{group object ID}",
  "appScopeId": null
}
```

**Not confirmed:** Microsoft documents role assignments to service principals and the `/Groups/` scope, but its examples don't show an `Application Mail.*` role. Nor do they say whether `New-ServicePrincipal` must be run in Exchange first. Test both before relying on this.

### Running the PowerShell unattended

[App-only sign-in](https://learn.microsoft.com/en-us/powershell/exchange/app-only-auth-powershell-v2) needs an app with a certificate, the `Exchange.ManageAsApp` permission and an Exchange role in each customer tenant, such as Exchange Administrator:

```powershell
Connect-ExchangeOnline -CertificateThumbprint "<thumbprint>" -AppId "<app ID>" -Organization "contoso.onmicrosoft.com"
```

`-CertificateThumbprint` only works on Windows. Use `-Certificate` or `-CertificateFilePath` elsewhere.

### Who does what

| Customer's admin | Us |
|---|---|
| Consents to the app | Provide the consent link |
| Chooses the mailboxes and manages the group | Provide a script with the app ID filled in |
| Runs the Exchange script, or approves someone to run it | Test that included mailboxes work and excluded ones are refused |

**We recommend that the customer runs the script.** We could automate it with `RoleManagement.ReadWrite.Exchange` or `Exchange.ManageAsApp`, but an app with that level of control could give itself access to any mailbox. That defeats the purpose of limiting it.

## Limitations

- **Changes are not instant.** They take [30 minutes to 2 hours](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac) to reach the app. The test command skips this delay, so it can pass before the app works.
- **Exclusive scopes** [don't restrict apps](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).
- **Limiting `Mail.Send` controls which mailboxes we send from, not who we send to.** This is our reading of how scopes work.
- **Application Access Policies don't limit RBAC grants.** They only restrict [permissions granted in Entra](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).

### To test: new mail notifications

Routing is likely to use Graph [change notifications](https://learn.microsoft.com/en-us/graph/outlook-change-notifications-overview), which tell us when a message arrives. Two points are unclear:

- **Not confirmed: whether notifications work with limited access.** The documentation doesn't mention RBAC for Applications. We need to test creating, receiving and renewing a subscription when `Mail.Read` is granted only in Exchange, and what happens when a mailbox is removed from the group.
- **Conflicting: whether basic access is enough.** The [Outlook notifications page](https://learn.microsoft.com/en-us/graph/outlook-change-notifications-overview) lists `Mail.ReadBasic` or `Mail.Read` for apps. The [create subscription page](https://learn.microsoft.com/en-us/graph/api/subscription-post-subscriptions?view=graph-rest-1.0) lists only `Mail.Read`.

If notifications don't work, the fallback is to check each mailbox regularly with a [delta query](https://learn.microsoft.com/en-us/graph/api/message-delta?view=graph-rest-1.0). Test this with limited access too.

## Wording for customer documentation

Confirm the setup by testing before publishing this.

> **Choosing which mailboxes we can access**
>
> To route and send email, we need permission to use your mailboxes. You can grant this in two ways:
>
> - **All mailboxes.** An administrator approves our app once. Microsoft's standard mail permissions cover every mailbox in your organisation, including any you add later.
> - **Chosen mailboxes only.** An administrator approves our app without mail permissions, then uses Exchange Online to give it access to a group of mailboxes. We can't read or send email from any other mailbox.
>
> The second option uses a Microsoft feature called Role Based Access Control (RBAC) for Applications. You control the group, and can add or remove mailboxes at any time. Changes can take up to two hours.
>
> If you choose this option, don't also approve mail permissions for our app in Microsoft Entra. That would give it access to every mailbox again.
>
> Finding your mailboxes uses separate read-only permissions, which still cover your whole organisation. They don't let us read or send email.

## Microsoft references

- [RBAC for Applications in Exchange Online](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac)
- [RBAC for Applications announcement](https://techcommunity.microsoft.com/t5/exchange-team-blog/announcing-public-preview-of-role-based-access-control-for/ba-p/3688228)
- [Application Access Policies (legacy)](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-access-policies)
- [Permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference)
- [Admin consent endpoint](https://learn.microsoft.com/en-us/entra/identity-platform/v2-admin-consent)
- [Adding a multi-tenant app to a tenant](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/create-service-principal-cross-tenant)
- [Graph role management (beta)](https://learn.microsoft.com/en-us/graph/api/resources/rolemanagement?view=graph-rest-beta)
- [App-only Exchange Online PowerShell](https://learn.microsoft.com/en-us/powershell/exchange/app-only-auth-powershell-v2)
- [Outlook change notifications](https://learn.microsoft.com/en-us/graph/outlook-change-notifications-overview)
