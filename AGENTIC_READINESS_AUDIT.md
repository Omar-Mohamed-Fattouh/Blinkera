# Blinkera agentic readiness audit

27 December 2026.

## Changes

Browser agents and assistive technologies use the same accessible interface. The work added clearer landmarks, page titles, primary headings, current-page indicators, labeled controls, loading and error status messages, and keyboard-accessible navigation. Notification actions moved into named three-dot menus while retaining their text labels.

## Browser workflow checks

Automated Chrome tests used accessible roles and labels where applicable, with temporary local sessions.

| Workflow | Result |
|---|---|
| Visitor opens the English homepage, follows How it works, then For suppliers | Passed |
| Anonymous visitor requests projects, messages, notifications, and admin | Redirected to sign-in; anonymous realtime request returned 401 |
| Buyer opens a project and its edit form | Passed; the form was not submitted |
| Buyer searches conversations | Passed |
| Buyer reads, saves, snoozes, archives, filters, bulk-updates, deletes, and opens notifications | Passed using temporary notifications, which were removed |
| Buyer requests operations pages | Redirected to the account page with an access-denied message |
| Provider opens the provider workspace and opportunities | Passed |
| Operations user opens the operations desk and opportunities | Passed |
| Open realtime connection after session revocation | Connection closed at the next heartbeat |

Not tested end to end: saving a profile or project edit, completing discovery, live Stripe payment, provider profile updates, and operations approval or rejection.

## WebMCP decision

WebMCP was not implemented. The [WebMCP draft](https://webmachinelearning.github.io/webmcp/) of 24 December 2026 is a W3C Community Group draft, not a W3C standard. It defines `window.toolManager.registerTool()` for secure contexts. Chrome documents an origin trial beginning with Chrome 149; Edge also has an origin trial. Firefox and Safari have tracking entries and no listed general implementation. The API is still changing, and Next.js does not require it for any Blinkera workflow.

If revisited, begin with read-only tools for public information and the current user's own project status. Reuse existing server authorization, validate inputs, and require explicit user confirmation for any change. Payments, publishing, approvals, and deletion should remain user-controlled.

## Security boundaries

No additional agent-facing endpoints were added. Server-side authentication, organization membership, and payment checks remain authoritative. Uploaded documents and messages are treated as untrusted AI input.
