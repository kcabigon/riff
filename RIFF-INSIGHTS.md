# Riff Insights rollout

## Storage proposal for Kyle

The admin page at `/admin/insights` previews current records for the latest 100 non-team accounts. Event collection requires a campaign start and an available Prisma delegate. Kyle coordinates the schema review and migration. This is the proposed model for that review.

```prisma
model InsightEvent {
  key         String   @id
  environment String
  at          DateTime @default(now())
  kind        String
  userId      String?
  user        User?    @relation(fields: [userId], references: [id], onDelete: Cascade)
  flowId      String?
  source      String?
  referral    String?
  subjectId   String?

  @@index([environment, at])
  @@index([userId])
  @@map("insight_events")
}
```

The inverse field on User would be `insightEvents InsightEvent[]`. Keep this table server-only, with access for the app's Prisma role and no client data API grants. After the schema lands, regenerate Prisma, replace the temporary optional delegate in `src/lib/insights/store.ts` with the generated delegate, and check event reads and writes on staging.

## Campaign setup

Leave `RIFF_INSIGHTS_START` unset to disable collection. Example for a staging deployment, using UTC:

```dotenv
RIFF_INSIGHTS_START=2027-01-01T00:00:00Z
```

Before enabling a campaign, confirm the event deletion date with Kyle and verify that writes work with the generated client.

1. Set `RIFF_INSIGHTS_START` to an ISO 8601 timestamp with a time zone in the target environment before building. Use a separate staging start for testing. The first 100 surviving non-team accounts created from that instant make up the report. Deleted accounts leave the report and the next eligible account takes their place. Sign-in totals cover all journeys since the start, including existing members.
2. Check a tagged visit and a magic link opened on a second device. Follow a copied club, riff and piece invitation through sign-in. Confirm each opens the intended destination and carries the referral. Confirm inbox delivery separately. A sent event means the email service accepted the request. Sign-in starts on the first email field edit or link request. A random browser ID groups retries for 24 hours. The link carries that ID to the authentication callback.
3. Verify an empty draft, typing past 10 and 100 words, publishing with a backdated display date, submitting to a riff and leaving club setup at each step. Check the admin view with a team account and the redirect with an ordinary account. Confirm the right environment is receiving new events before sending traffic.
4. Compare first-touch sources with `?utm_source=reddit`, `instagram`, `substack`, `bluesky`, `discord` or `newsletter`. Untagged entries use the invitation type, public piece or direct/unknown. A separately matched invitation code identifies a potential referrer. Browser-reported shares and referrals require manual review before any reward.
5. Review collection after the last account has had a full 31 days. Unset the start and redeploy to disable recording. Agree a deletion date for the campaign's event rows with Kyle before launch. Account deletion cascades to authenticated events. Anonymous rows need their own expiry.

## Interpretation

The report falls back to current records if a campaign exceeds 50,000 events, so an incomplete history is never presented as a complete funnel.

The browser records visible page visits and tab returns, grouped into half-hour intervals per account. Day 1 is hours 24–48 after account creation. Days 7 and 30 use the same 24-hour duration. A missing visit means no observed visit. Cookie blocking, disabled JavaScript and collection outages can cause gaps.

Events contain fixed milestone names, timestamps, environment, IDs and allowlisted source labels. Writing milestones use saved word counts. The report reads names and activity metadata from existing records. It excludes writing, comments, email addresses and magic-link credentials from the event payload. The dashboard falls back to current records when event history is unavailable.
