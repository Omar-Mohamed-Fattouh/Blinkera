# NEXT_TASKS

## Now

1. **Proposal evaluation slice** (next acceptance gap):
   - Deterministic scoring profiles (category-configurable weights)
   - Admin shortlist + recorded override reason
   - Tests for scoring + tenant isolation on proposals
   - Do not auto-award

2. Wire NestJS modules for projects/opportunities/proposals (business logic currently in Next server actions + database package).

3. Customer recommendation UI only after admin shortlist approval.

## Done recently

- Full web AR/EN i18n (`next-intl`, `/en` + `/ar`, RTL) — push when requested.

## Next

1. Notifications for opportunity matches and proposal submissions  
2. Labeled AI evaluation adapter (separate from deterministic scores)  
3. Agreement + commission calculation after accept  

## Blocked

Docker Compose smoke; SMTP; Paymob; OpenAI.
