# Setup guide

Working demo with synthetic data: a GoHighLevel sub-account, four n8n workflows, one Google Sheet, Anthropic API. Exports contain placeholders instead of IDs; credentials are not included.

## What you need
- GoHighLevel account (a trial is enough) with a Private Integration token
- n8n (self-hosted or cloud)
- Anthropic API key (the demo uses a small, fast Claude model; the model name is set in the `Anthropic classify` node)
- Google service account with access to one Google Sheet

## n8n
1. Import the four files from `workflows/` (export notes in `workflows/README.md`). They are inactive.
2. Create credentials: Header Auth for the GHL webhook (`X-Webhook-Secret`), Header Auth for the GoHighLevel API (`Authorization: Bearer <Private Integration token>`), Anthropic API, Google Service Account. Keys never go into this repository.
3. Re-select the credentials in each node and replace every `YOUR_...` placeholder (location, pipeline, stage, custom field, spreadsheet IDs).
4. The clinic name, the booking link `https://example.com/book-demo-clinic`, the email subjects and the footer are copied into these nodes: `Anthropic classify` and `Route and guard` (WF1), `Find draft and guard it` and `Send approved email` (WF2), `Pick contacts that are due` (WF3). Change them there and keep them in step with `src/config.js`. Optional: set `SENDER` in `Route and guard` to a sender address; empty means the GoHighLevel default.
5. Webhook paths: `follow-up-reply` (WF1 Reply Listener) and `follow-up-approve` (WF2 Approve and Send). GoHighLevel calls them with the `X-Webhook-Secret` header.
6. Google Sheet with two tabs: `Funnel` (header: date, source, leads, replied, replied_pct, booked, booked_pct, stages) and `Errors` (header: timestamp, workflow, node, message, execution). `YOUR_GOOGLE_SHEET_ID` and `YOUR_LOG_SPREADSHEET_ID` can point to the same sheet.

## GoHighLevel
- Pipeline stages: New Lead, Contacted, Replied, Booking link sent, Booked, No-show, Dormant, Unsubscribed.
- Contact custom field `Follow Up Date` (date); its ID replaces `YOUR_FOLLOW_UP_DATE_CUSTOM_FIELD_ID`.
- Contact tags used: f07_start, f07_contacted, f07_need_approval, f07_approve, f07_approved_sent, f07_later, f07_reactivated, f07_unsubscribed, f07_book_sent, f07_booked, f07_review, f07_reply_pending.
- Workflows: form -> tag f07_start; three-email sequence; stop conditions; "Customer replied" -> tag f07_reply_pending and webhook to n8n, then a staff task if the tag is still there after about 2 minutes (n8n removes it once the reply is handled); tag f07_approve -> webhook; appointment -> tag f07_booked, move to Booked, reminders; no-show -> move to No-show, follow-up email.
- Every email template ends with the business footer and "reply STOP".
- Staff may edit a draft inside its task but must keep the `DRAFT:` and `Summary:` lines: WF2 sends the text between them, with the footer.

## Before going live for a client
- Sender domain (SPF, DKIM, DMARC), unsubscribe link and postal address.
- Real wait intervals, time zone, task assignee and notifications.
- Fact base for drafts; review `src/config.js` and run `node tests/run_tests.js`.
