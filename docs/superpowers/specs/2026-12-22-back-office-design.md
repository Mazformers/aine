# AÏNE back office: design

Date: 22 December 2026. Approved look: canvas "AÏNE back office mockups" (https://claude.ai/artifact/72osBz1PYYnjnPSUQQjuuX), screens Today, Board and Client record.

## Intent

AÏNE runs every enquiry and commission through message threads today, with clients and with the manufacturer. Nothing records where each one stands. The back office is one private place where the people running AÏNE can manage enquiries, track them and see what is progressing, from first contact to the piece being signed for.

It also answers the questions AÏNE's own documents raise. The supplier workflow asks for brief data to be recorded and reviewed every ten commissions. The sales playbook turns on conversion by segment, with Segment B at 45% of enquiries converting at half of Segment A's rate, and on following up enquiries that go quiet.

## Who uses it

- The founder, the business partner and the marketing team.
- Everyone sees and edits everything, for now (owner's decision). No roles beyond the artifact owner.
- Each person signs in with their own Claude account. Every change records who made it.

## Goals

1. Every enquiry becomes a record, whatever channel it came from: the website brief, an Instagram DM, email, a referral.
2. Each record shows its stage, who owns it, when the client was last contacted and what happens next.
3. Anything quiet for 5 days or more is flagged, so no follow-up is missed.
4. The numbers that test the business: enquiries by source, conversion by segment, average commission value, margin, and what people ask for (metal, carat range, shape, occasion).
5. It looks and moves like AÏNE: the approved mockups are the target.

## Non-goals

- No payments taken or invoices sent. It records amounts and dates only.
- No messaging. Conversations stay in email, Instagram and the manufacturer's chat; the back office records the outcome.
- No client-facing access. Clients never see it.
- No public website changes in this project.

## Anti-goals (a failure even if it works)

- Keeping it up to date takes longer than the messages did. Logging a contact must take under 30 seconds.
- Anything that slows the first reply to a new enquiry.
- Client details visible to anyone outside the three users.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Shared tracker sheet | Ready in an hour, anyone can edit. Never feels like AÏNE; no board, no motion. |
| **B** | **Private AÏNE back office built here, with shared data** | **Exactly the jobs described, in AÏNE's look. Each user needs a Claude account. Website briefs need one click to import, as a public visitor cannot write into it.** |
| C | Off-the-shelf CRM (HubSpot, Airtable) | Website form feeds it directly; mature. Per-seat monthly cost, generic, outside everything built so far. |

Chosen: **B**, with visuals and animation as an explicit priority (owner's decision).

## What it holds

One record per enquiry, which becomes a commission when approved.

- **Client:** name or names, email, phone, Instagram handle, who the piece is for.
- **Source:** website brief, Instagram, email, referral, Pinterest, other. **Segment:** A, B, C or D, as the sales playbook defines them.
- **Owner:** one of the three users.
- **Stage:** Enquiry, Replied, Render, Approved, With the maker, Balance due, Delivered; plus Closed (did not proceed), with a reason.
- **Brief:** shape, size, setting, band, metal, guide range shown, what they wear now, date, notes. Same option lists as the website builder.
- **Money:** quoted price; deposit amount and date paid; balance amount and date paid; maker's cost. All AUD including GST except maker's cost.
- **Maker:** order reference, date sent, due date, date received.
- **Next step:** what, who, when.
- **History:** dated entries of type contact, note, stage change or payment, each with who and what. A contact entry updates "last contact".

## Screens

As in the approved mockups.

1. **Today:** greeting and summary line; four headline numbers (open enquiries, waiting on us, with the maker, approved this month); "Needs you today" (new briefs, quiet 5+ days, next steps due, balances due); "Where everything is" (count per stage); "What is converting" (enquiry to approved, by segment, last 90 days); "Where enquiries came from this month" for marketing.
2. **Board:** a column per stage; cards show client, piece, value, owner, days since contact; rust border after 5 quiet days (not on Delivered). Drag a card to change its stage, which writes a stage-change history entry. Filters: Everyone, Mine, Gone quiet.
3. **Client record:** stage line, next step, history with an add-note box, brief, money, maker. "Log a contact" and "Move to next stage" buttons.
4. **New enquiry:** a short form (name, source, contact, what they want, owner). Pasting a website brief email into it fills the brief fields.
5. **Closed enquiries:** a list, kept for the numbers.

Motion: entrances rise in sequence, bars grow, the stage line fills, the ring draws itself, the inbox button glows when new briefs are waiting. All of it stops under reduced motion.

## Getting enquiries in

- **Quick add** for DMs, emails and referrals, from any screen.
- **Website briefs** arrive by email (FormSubmit, currently test@test.com). A "Check inbox" button reads new brief emails through the signed-in user's mail connector and turns each into a record, skipping ones already imported. Until a real inbox and connector exist, briefs are added by pasting the email into New enquiry.

## Constraints

- Lives on claude.ai as a private artifact with a shared database. All three users must be able to open and edit it.
- Volume: about 2 commissions a month in year one rising to about 15 by year five, so tens to a few hundred records a year.
- No photos stored in records in version 1.
- Client personal information: kept private to the three users; nothing exported automatically.
- Sample data in the mockups is not loaded into the real back office.

## Calls made in writing this up (not yet confirmed by the owner)

- Enquiries that do not proceed move to Closed with a reason; nothing is deleted from the screens. Only the artifact owner can delete a record.
- Enquiries already in progress are entered by hand with quick add; there is no import from message history.
- Segments use the playbook's A to D, with its descriptions shown as help text.
- Renders are not attached in version 1; the history entry notes when one was sent.

## Open questions for the owner

1. Are the business partner and the marketing team in the same Claude organization as the owner, or on their own accounts? (Decides how they are given edit access.)
2. Which inbox will website briefs go to, and is it Gmail or Outlook? (Decides whether "Check inbox" ships in version 1.)

## Left to the builder

Data layout, how drag and drop is done, how the brief email is parsed, empty states, and how the numbers are computed, within the rules above.
