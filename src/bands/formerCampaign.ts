import type { PartyCampaignEntry } from '../foundry/PartyAccess.js';
import { normalizeCampaign } from './partyCampaign.js';
import type { CampaignChoice } from './partyCampaign.js';

/**
 * The campaign a "Former" party's character came from. Added 2026-12-25.
 *
 * ⭐ COO's server moves the sheet of a player who stopped posting into a "Former" party, and notes the campaign it
 * came from on that party: `flags.coo.former[actorId] = { campaign: "C06", ... }` (ComeOnOverUno,
 * `infra/foundry/provisioner/former-party-rules.mjs`). The party itself never gets a campaign code, because Tongs
 * would then offer it to new sheets. So the note is the exact answer, wherever the character's token stands.
 *
 * ⛔ ASKED ONLY WHEN NO CODED PARTY ANSWERED. A former C11 character helping out in a C06 fight must not turn that
 * fight "mixed" and silence it.
 *
 * ⚠️ A note counts only while the party still lists the character: a GM who moves a sheet back by hand leaves the
 * note behind until the server's next run.
 */
export function withFormerCampaign(
  parties: readonly PartyCampaignEntry[],
  place: (parties: readonly PartyCampaignEntry[]) => CampaignChoice
): CampaignChoice {
  const choice = place(parties);
  return choice.kind === 'none' ? place(parties.flatMap(notedMembers)) : choice;
}

/** Each noted member as a party of one, so the ordinary matching places it. */
function notedMembers(party: PartyCampaignEntry): PartyCampaignEntry[] {
  const notes = (party.former ?? {}) as Readonly<Record<string, { campaign?: unknown } | null>>;
  return party.members.flatMap((uuid) => {
    const campaign = normalizeCampaign(notes[uuid.replace(/^Actor\./, '')]?.campaign);
    return campaign === ''
      ? []
      : [{ uuid: party.uuid, name: party.name, campaign, members: [uuid] }];
  });
}
