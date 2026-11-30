# ADR 0003: Organization projects and provider profiles

## Status

Accepted for the current slice.

## Context

Authenticated request drafts already belong to the active organization. Customers need a private place to group that work, and organizations need a way to describe services without implying that Blinkera has verified them or matched them to a request.

## Decision

- A project belongs to one organization. Members can create, read, and update projects. Status moves from `draft` to `active`, then to `completed` or `cancelled`. `completed` and `cancelled` are terminal. Projects are not published to providers.
- A request draft can be attached only when it is an unpublished draft owned by the same organization. The check runs in the same transaction as the update.
- A provider profile belongs to one organization. Owners and admins can save it and change it between `draft` and `listed`. Members can read it. The directory returns listed profiles only, and only the organization name, slug, summary, service area, categories, and capabilities.
- Listing means a signed-in, verified user can see the profile. It is not verification, matching, or an offer.

## Consequences

Offers, request publication, provider selection, and AI-assisted matching remain separate work. The directory is unavailable until account configuration and the database are present; the pages say so instead of showing sample providers.
