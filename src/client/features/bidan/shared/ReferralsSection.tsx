import { api, unwrap } from "@client/api";
import ReferralsView from "@client/features/referrals/ReferralsView";
import { childDisplayName } from "@client/lib/format";
import type { ActFn } from "@client/features/bidan/shared/types";

interface ReferralsSectionProps {
  data: any;
  referrals: any[];
  busy: boolean;
  act: ActFn;
  puskesmasName: string;
}

/** Halaman Rujukan: bungkus ReferralsView dengan handler keputusan dari container. */
export default function ReferralsSection(props: ReferralsSectionProps) {
  const act = props.act;
  const referrals = () => props.referrals;

  return (
    <ReferralsView
      referrals={props.referrals}
      counts={props.data.referral_counts}
      busy={props.busy}
      onDecide={(id, decision) => {
        const r = referrals().find((x) => x.id === id);
        void act(
          () =>
            unwrap(api.api.referrals({ id }).decide.post({ decision }) as any),
          decision === "APPROVE"
            ? `Rujukan ${r ? childDisplayName(r) : "anak"} disetujui — lanjut kirim ke ${props.puskesmasName}.`
            : `Rujukan ${r ? childDisplayName(r) : "anak"} ditolak.`,
        );
      }}
      onSend={(id) => {
        const r = referrals().find((x) => x.id === id);
        void act(
          () => unwrap((api.api as any).referrals({ id }).send.post() as any),
          `Rujukan ${r ? childDisplayName(r) : "anak"} dikirim ke ${props.puskesmasName}.`,
        );
      }}
      onResolve={(id, notes) => {
        const r = referrals().find((x) => x.id === id);
        void act(
          () =>
            unwrap(
              (api.api as any).referrals({ id }).resolve.post({ notes }) as any,
            ),
          `Rujukan ${r ? childDisplayName(r) : "anak"} ditandai selesai ditangani.`,
        );
      }}
    />
  );
}
