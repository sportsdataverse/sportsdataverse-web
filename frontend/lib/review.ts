import type { Db } from "mongodb";
import { audit } from "./communityAudit.ts";
import { createInvite, inviteUrl } from "./discord.ts";
import { discordInviteEmail, sendEmail } from "./email.ts";
import { isReservedEmail } from "./joinSchema.ts";
import { eraseContact, subscribeToResend } from "./newsletter.ts";
import { deleteResponsesForPerson } from "./responses.ts";
import { deleteStickerRequestsForPerson } from "./stickers.ts";
import { contactProperties } from "./survey.ts";
import {
  deletePerson, syncNewsletterContact, findPersonById, recordDiscordInvite, setReviewStatus,
  type PersonDoc, type PersonId,
} from "./people.ts";

/**
 * Every reviewer action, as pure logic over an injected db and fetch — the same
 * shape as lib/join.ts, for the same reason: the admin routes stay thin and the
 * decisions are testable without a database or a Discord server.
 *
 * The order never changes: record the decision first, then attempt the outbound
 * work. A Discord outage or a missing sender costs an invite, never a decision.
 * None of the five exported functions may throw — a database read or write that
 * fails resolves to a result object like everything else, because the admin UI
 * has nothing to render for a rejected promise.
 */
export type ReviewDeps = {
  db: Db;
  reviewer: string;
  resendApiKey?: string;
  resendFrom?: string;
  discordBotToken?: string;
  discordChannelId?: string;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  log?: (m: string) => void;
};

export type InviteResult = { ok: boolean; inviteUrl?: string; emailed: boolean; message: string };

const nowOf = (deps: ReviewDeps) => (deps.now ?? (() => new Date()))();

function liveInvite(person: PersonDoc | null, now: Date): { code: string } | null {
  if (!person?.discord) return null;
  return person.discord.expiresAt.getTime() > now.getTime() ? { code: person.discord.code } : null;
}

/**
 * For both logs and responses, reduce a caught error down to a category and
 * an HTTP status, never the raw body. Resend's own error responses can echo
 * the request back on a validation failure, and that request carries the
 * person's email address — never repeat it in logs or reviewer messages.
 */
function summarizeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const http = /^(Discord|Resend) (\d{3}):/.exec(msg);
  if (http) return `${http[1]} ${http[2]}`;
  if (/^DISCORD_(BOT_TOKEN|INVITE_CHANNEL_ID) is not set$/.test(msg)) return msg;
  if (/not set$/.test(msg)) return "missing config";
  return "request failed";
}

type FoundPerson = { ok: true; person: PersonDoc } | { ok: false; message: string };

/** Every function's first step: look a person up without ever throwing. */
async function safeFindPerson(deps: ReviewDeps, personId: PersonId): Promise<FoundPerson> {
  let person: PersonDoc | null;
  try {
    person = await findPersonById(deps.db, String(personId));
  } catch {
    deps.log?.(`db read failed for person ${String(personId)}`);
    return { ok: false, message: "Couldn't read that record — try again." };
  }
  if (!person || person.deletionPending) return { ok: false, message: "No such person." };
  return { ok: true, person };
}

async function mintAndSend(deps: ReviewDeps, person: PersonDoc, now: Date): Promise<InviteResult> {
  const existing = liveInvite(person, now);
  let code: string;
  if (existing) {
    code = existing.code;
  } else {
    let invite: { code: string; expiresAt: Date };
    try {
      invite = await createInvite({
        botToken: deps.discordBotToken,
        channelId: deps.discordChannelId,
        fetchImpl: deps.fetchImpl,
        now: () => now,
      });
    } catch (e) {
      const msg = summarizeError(e);
      deps.log?.(`discord invite failed for person ${String(person._id)}: ${msg}`);
      return { ok: false, emailed: false, message: msg };
    }
    try {
      await recordDiscordInvite(deps.db, person._id, invite, now);
    } catch {
      // Discord already issued this code — and burned one of its 3 uses — before
      // the write failed. Reporting this as "Discord failed" would send the admin
      // to re-mint, orphaning the first invite for good; say what actually broke.
      deps.log?.(`discord invite record failed for person ${String(person._id)}`);
      return {
        ok: false,
        emailed: false,
        inviteUrl: inviteUrl(invite.code),
        message: `Discord issued an invite but we couldn't save it — record this code by hand: ${inviteUrl(invite.code)}`,
      };
    }
    code = invite.code;
  }
  const url = inviteUrl(code);
  if (!deps.resendFrom || !person.email) {
    return { ok: true, inviteUrl: url, emailed: false, message: "Invite ready — send it yourself (no sender configured)." };
  }
  try {
    await sendEmail({ from: deps.resendFrom, to: person.email, ...discordInviteEmail(url) }, { apiKey: deps.resendApiKey, fetchImpl: deps.fetchImpl });
    return { ok: true, inviteUrl: url, emailed: true, message: "Invite emailed." };
  } catch (e) {
    deps.log?.(`discord invite email failed for person ${String(person._id)}: ${summarizeError(e)}`);
    return { ok: true, inviteUrl: url, emailed: false, message: "Invite ready, but the email failed — send it yourself." };
  }
}

export async function approve(deps: ReviewDeps, personId: PersonId): Promise<InviteResult> {
  const now = nowOf(deps);
  const found = await safeFindPerson(deps, personId);
  if (!found.ok) return { ok: false, emailed: false, message: found.message };
  // approve mints and sends a Discord invite — never for someone who did not
  // ask for one, no matter which admin view the button was clicked from
  if (!found.person.wants.discord) {
    return { ok: false, emailed: false, message: "This person didn't ask for Discord — nothing to approve." };
  }
  // spec -> Errors: "Never mark approved without a stored invite code." The
  // invite comes first because the decision's meaning depends on it: the Queue
  // view lists only `status: "pending"`, so stamping `approved` on a mint that
  // failed would drop someone holding nothing out of the one view an admin
  // works from. lib/join.ts rolls the same failure back to `pending` already.
  const minted = await mintAndSend(deps, found.person, now);
  if (!minted.ok) return { ...minted, message: `${minted.message} They stay in the queue.` };
  try {
    await setReviewStatus(deps.db, found.person._id, "approved", deps.reviewer, now);
  } catch {
    deps.log?.(`db write failed for person ${String(personId)}`);
    return { ...minted, ok: false, message: `${minted.message} The approval itself didn't save — try Approve again.` };
  }
  return minted;
}

export async function resendInvite(deps: ReviewDeps, personId: PersonId): Promise<InviteResult> {
  const now = nowOf(deps);
  const found = await safeFindPerson(deps, personId);
  if (!found.ok) return { ok: false, emailed: false, message: found.message };
  const { person } = found;
  // the same gate approve has: a resend mints against the current answer, so
  // someone whose latest /join said "no Discord" must not get a fresh invite
  if (!person.wants.discord) {
    return { ok: false, emailed: false, message: "This person didn't ask for Discord — nothing to resend." };
  }
  // the human-review gate is the point: a resend must never be a back door
  // around a decision that already stands, or around one never made at all
  if (person.status === "declined") {
    return { ok: false, emailed: false, message: "This person was declined — resend is not available." };
  }
  if (person.status !== "approved" && person.status !== "auto") {
    return { ok: false, emailed: false, message: "Not yet approved — approve them first, then resend." };
  }
  return mintAndSend(deps, person, now);
}

export async function decline(
  deps: ReviewDeps,
  personId: PersonId,
  reason: string,
  notify: boolean
): Promise<{ ok: boolean; message: string }> {
  const now = nowOf(deps);
  const found = await safeFindPerson(deps, personId);
  if (!found.ok) return found;
  // `declined` is the Discord decision, and every newsletter and survey row is
  // stamped `pending` too — declining one of those says nothing true, mails a
  // Discord refusal to someone who never mentioned Discord, and (before
  // requeue existed) locked a future request out for good. Same gate approve has.
  if (!found.person.wants.discord) {
    return { ok: false, message: "This person didn't ask for Discord — nothing to decline." };
  }
  try {
    await setReviewStatus(deps.db, found.person._id, "declined", deps.reviewer, now, reason);
  } catch {
    deps.log?.(`db write failed for person ${String(personId)}`);
    return { ok: false, message: "Couldn't save that decision — try again." };
  }
  if (!notify || !deps.resendFrom || !found.person.email) return { ok: true, message: "Declined." };
  try {
    await sendEmail(
      {
        from: deps.resendFrom,
        to: found.person.email,
        subject: "About your SportsDataverse Discord request",
        html: `<p>Thanks for asking to join our Discord. We're not able to add you right now.</p><p>${reason}</p><p>— SportsDataverse</p>`,
        text: `Thanks for asking to join our Discord. We're not able to add you right now.\n\n${reason}\n\n— SportsDataverse`,
      },
      { apiKey: deps.resendApiKey, fetchImpl: deps.fetchImpl }
    );
    return { ok: true, message: "Declined and notified." };
  } catch (e) {
    deps.log?.(`decline email failed for person ${String(personId)}: ${summarizeError(e)}`);
    return { ok: true, message: "Declined; the email failed." };
  }
}

/**
 * The way back out of `declined`. Without it the state is terminal: no view's
 * queue lists a declined person, `/join` will not re-open them, and the only
 * other exit is Delete, which also destroys their newsletter record. A misclick
 * is not a lifetime ban, and someone declined in 2026 may be an org member in
 * 2027 — this puts them back in front of the next admin.
 */
export async function requeue(deps: ReviewDeps, personId: PersonId): Promise<{ ok: boolean; message: string }> {
  const now = nowOf(deps);
  const found = await safeFindPerson(deps, personId);
  if (!found.ok) return found;
  if (found.person.status !== "declined") {
    return { ok: false, message: "Only a declined person can be put back in the queue." };
  }
  // the same gate approve, decline and resend have: the Queue view asks for
  // `wants.discord: true`, so requeueing someone whose latest answer is "no"
  // would drop them into `pending` where no view looks — invisible to everyone
  if (!found.person.wants.discord) {
    return { ok: false, message: "This person didn't ask for Discord — nothing to put back in the queue." };
  }
  try {
    await setReviewStatus(deps.db, found.person._id, "pending", deps.reviewer, now);
  } catch {
    deps.log?.(`db write failed for person ${String(personId)}`);
    return { ok: false, message: "Couldn't save that decision — try again." };
  }
  return { ok: true, message: "Back in the queue." };
}

export async function retrySync(deps: ReviewDeps, personId: PersonId): Promise<{ ok: boolean; message: string }> {
  const now = nowOf(deps);
  const found = await safeFindPerson(deps, personId);
  if (!found.ok) return found;
  const { person } = found;
  if (!person.email) return { ok: false, message: "This person has no email on file to sync." };
  // the double opt-in design exists so we never hold an address nobody offered —
  // an admin retry button must not be the one path that skips consent
  if (!person.wants.newsletter) return { ok: false, message: "This person didn't ask for the newsletter — nothing to sync." };
  // a reserved domain (@example.com and friends, from CI walkthroughs) was kept
  // off the real list on purpose; a retry must not be the way it gets there
  if (person.newsletter && "skipped" in person.newsletter) {
    return { ok: false, message: "This address is a reserved domain — it is never sent to Resend." };
  }
  // a confirmation was sent and never clicked: syncing now would hand Resend an address
  // whose owner never agreed. Single opt-in never writes `pending`, so it is unaffected.
  if (person.newsletter && "pending" in person.newsletter && !person.newsletter.confirmedAt) {
    return { ok: false, message: "This person hasn't confirmed their newsletter subscription yet — a retry won't add them." };
  }
  if (person.newsletter && "unsubscribed" in person.newsletter && person.newsletter.unsubscribed) {
    return { ok: false, message: "This person unsubscribed from the newsletter — a retry won't resubscribe them." };
  }
  const email = person.email;
  const confirmedAt = person.newsletter && "confirmedAt" in person.newsletter ? person.newsletter.confirmedAt : undefined;
  try {
    const result = await syncNewsletterContact(deps.db, person._id, now, () => subscribeToResend(
      email,
      { apiKey: deps.resendApiKey, fetchImpl: deps.fetchImpl, log: deps.log },
      person.profile ? contactProperties(person.profile) : undefined
    ), confirmedAt);
    if (result === "busy") return { ok: false, message: "Contact unavailable or busy. Check again in one minute." };
    if (result === "failed") return { ok: false, message: "Newsletter sync failed. Try again in one minute." };
    if (result === "unrecorded") return { ok: false, message: "Resend has the contact, but we couldn't record it here. Have an operator reconcile it before retrying." };
    return { ok: true, message: result === "unsubscribed" ? "Synced — the contact is unsubscribed in Resend." : "Synced." };
  } catch {
    deps.log?.("Newsletter sync interrupted");
    return { ok: false, message: "Newsletter sync failed. Check the contact before retrying." };
  }
}

/**
 * Claim first and remove the owner last. A crash leaves a retryable queue
 * entry, even after a partial cascade. Published listings are public records.
 */
export async function removePerson(deps: ReviewDeps, personId: PersonId): Promise<{ ok: boolean; message: string }> {
  const people = deps.db.collection<PersonDoc>("people");
  const now = nowOf(deps);
  let stage = "starting removal";
  try {
    let person = await people.findOne({ _id: personId });
    if (!person) return { ok: false, message: "No such person." };
    if (!person.deletionPending) {
      // As with the community toggle, audit the attempt first. The conditional
      // claim preserves a pre-existing suppression and the original actor on retry.
      const suppressed = !!person.doNotContact;
      if (!suppressed) {
        stage = "recording the no-contact request";
        await audit(deps.db, { kind: "dnc_on", by: deps.reviewer, at: now, personId });
      }
      stage = "claiming removal";
      person = await people.findOneAndUpdate(
        { _id: personId, deletionPending: { $ne: true }, doNotContact: { $exists: suppressed } },
        { $set: { deletionPending: true, updatedAt: now, ...(!suppressed && { doNotContact: { at: now, by: deps.reviewer } }) } },
        { returnDocument: "after" }
      );
      if (!person) return { ok: false, message: "Record changed. Refresh before retrying." };
    }
    if (person.contactWriteActive) {
      return { ok: false, message: "Contact update unresolved. Check again in one minute. If still pending, verify the write with the operator." };
    }
    if (person.intakeUntil && person.intakeUntil >= now) {
      return { ok: false, message: "A submission may still be saving. Retry removal in one minute." };
    }
    if (person.contactWriteUntil && person.contactWriteUntil >= now) {
      return { ok: false, message: "Newsletter sync may still be running. Retry removal in one minute." };
    }
    stage = "removing sticker requests";
    await deleteStickerRequestsForPerson(deps.db, personId);
    stage = "removing survey responses";
    await deleteResponsesForPerson(deps.db, personId);
    stage = "removing pending submissions";
    await deps.db.collection("packages").deleteMany({ submittedBy: personId, published: { $ne: true } });

    const n = person.newsletter;
    const linked = n && "resendContactId" in n;
    // A failed create can leave an unrecorded contact. Never send skipped
    // or unconfirmed addresses to Resend just to check for one.
    const possibleOrphan = !n ? person.wants?.newsletter : "pending" in n && !!n.confirmedAt;
    if (linked || person.contactWriteUntil || (possibleOrphan && (!person.email || !isReservedEmail(person.email)))) {
      stage = "checking the newsletter contact";
      const cleared = await eraseContact(
        { apiKey: deps.resendApiKey, fetchImpl: deps.fetchImpl }, person.email, linked ? n.resendContactId : undefined
      );
      if (!cleared) {
        return { ok: false, message: "Removal incomplete. Check the contact and permissions in Resend, then retry from Pending removals." };
      }
    }

    stage = "removing the community record";
    const gone = await deletePerson(deps.db, personId, linked ? n.resendContactId : undefined);
    if (!gone) return { ok: false, message: "Record changed. Refresh Pending removals before retrying." };
    return { ok: true, message: "Community record and associated private submissions removed. Published packages and API accounts are separate." };
  } catch {
    deps.log?.(`Community removal interrupted while ${stage}`);
    return { ok: false, message: `Could not confirm completion while ${stage}. Refresh and retry any pending removal.` };
  }
}
