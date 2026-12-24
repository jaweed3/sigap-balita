/**
 * Perakit balasan bot WhatsApp untuk ibu (domain murni — tanpa DB/IO).
 *
 * Bot hanya menjawab dari data posyandu yang diberikan pemanggil
 * (status imunisasi, hasil timbang, ringkasan status, jadwal) dan template tetap.
 * Di luar itu intent UNKNOWN diteruskan ke bidan/kader manusia —
 * bot tidak mengarang dan tidak memberi nasihat klinis. Satu-satunya
 * arahan mendesak adalah rujukan segera ke puskesmas/IGD pada tanda
 * bahaya, dan itu pun sambil meneruskan laporan ke bidan.
 */
export type {
  MotherBotContext,
  MotherBotImmunization,
} from "@server/modules/messages/domain/parentBot/context";
export {
  buildIdentityAmbiguousReply,
  buildMotherReply,
  buildPullLimitReply,
  buildSelectChildReply,
} from "@server/modules/messages/domain/parentBot/replies";
export {
  buildNotRegisteredReply,
  buildRegisterConfirmText,
  buildRegisterIncompleteText,
  buildRegisterInviteText,
  buildRegisterMismatchText,
  buildRegisterRetryText,
  buildRegisterThanksText,
  buildVoiceFallbackText,
  buildVoiceNoInviteText,
} from "@server/modules/messages/domain/parentBot/registerTexts";
