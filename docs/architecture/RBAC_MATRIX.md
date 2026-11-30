# RBAC permissions matrix

Authorization is evaluated on the server only. Roles below are target-state; current code implements org `owner`/`admin`/`member` with a smaller permission set.

## 1. Organization kinds

| Kind | Purpose |
|---|---|
| `customer` | Submits projects, receives recommendations |
| `provider` | Receives opportunities, submits proposals |
| `platform` | Blinkera internal operations |

A user may belong to multiple organizations; the **active organization** (session) scopes tenant actions.

## 2. Baseline org roles (EXISTS today)

| Permission | owner | admin | member |
|---|---|---|---|
| organization:read | ✓ | ✓ | ✓ |
| organization:update | ✓ | ✓ | |
| organization:delete | ✓ (disabled in product) | | |
| member:invite / remove | ✓ | ✓ | |
| request:create / read | ✓ | ✓ | ✓ |
| project:create / read / update | ✓ | ✓ | ✓ |
| provider:read | ✓ | ✓ | ✓ |
| provider:manage | ✓ | ✓ | |

## 3. Target customer roles

| Capability | Business Owner | Procurement Manager | Project Manager | Company Member |
|---|---|---|---|---|
| Manage org profile | ✓ | | | |
| Invite members | ✓ | ✓ | | |
| Create/edit projects | ✓ | ✓ | ✓ | limited |
| Approve AI requirements | ✓ | ✓ | ✓ | |
| Accept recommendations | ✓ | ✓ | | |
| View financial summaries | ✓ | ✓ | | |

## 4. Target provider roles

| Capability | Provider Owner | Company Admin | Proposal Manager | Sales / BD | Employee |
|---|---|---|---|---|---|
| Manage company profile | ✓ | ✓ | | | |
| Verification submission | ✓ | ✓ | | | |
| View invitations | ✓ | ✓ | ✓ | ✓ | limited |
| Submit/revise proposals | ✓ | ✓ | ✓ | ✓ | |
| View commission obligations | ✓ | ✓ | | | |
| Messaging on awarded work | ✓ | ✓ | ✓ | ✓ | ✓ |

## 5. Target platform roles

| Capability | Super Admin | Platform Admin | Opportunity Manager | Proposal Reviewer | Finance | Support | Compliance |
|---|---|---|---|---|---|---|---|
| User/org admin | ✓ | ✓ | | | | | |
| Publish opportunities | ✓ | ✓ | ✓ | | | | |
| Shortlist / recommend | ✓ | ✓ | ✓ | ✓ | | | |
| Fee policies | ✓ | ✓ | | | ✓ | | |
| Payments / reconciliation | ✓ | | | | ✓ | | |
| Override with audit reason | ✓ | ✓ | ✓ | ✓ | | | ✓ |
| View PII for support | ✓ | ✓ | limited | | | ✓ | ✓ |
| Prompt / AI config | ✓ | ✓ | | | | | |

## 6. Resource rules

- Customer project: members of owning customer org (+ platform roles with audit).  
- Opportunity provider view: eligible invited/matched providers only; sanitized fields.  
- Proposal: owning provider org; customer sees only approved recommendations.  
- Commission/payment: platform finance + relevant counterparty per mode; never expose internal margins broadly.  
- Documents: owner org or explicitly shared participants.

## 7. Implementation plan

1. Keep current grants working.  
2. Add `organization.kind`.  
3. Introduce role enums per kind in `packages/domain`.  
4. NestJS guards call domain policy with membership loaded from DB.  
5. Add authorization tests for cross-tenant denial on every new module.
