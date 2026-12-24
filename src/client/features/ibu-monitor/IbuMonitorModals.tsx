import { Show } from "solid-js";
import type { ChildDetail } from "@client/api";
import ChildDetailModal, {
  type ChildProfileInput,
} from "@client/components/ChildDetailModal";
import AddMotherModal, {
  type NewMotherInput,
} from "@client/components/AddMotherModal";

interface Props {
  detail: ChildDetail | null;
  puskesmasName?: string | null;
  busyRef: boolean;
  showAdd: boolean;
  onCloseDetail: () => void;
  onCreateReferral: (child: any, reason: string) => Promise<void>;
  onSaveMotherPhone: (child: any, phone: string) => Promise<void>;
  onSaveProfile: (child: any, input: ChildProfileInput) => Promise<boolean>;
  onSendRegisterInvite: (child: any) => Promise<void>;
  onDecideRegisterUpdate: (
    child: any,
    decision: "APPROVE" | "REJECT",
  ) => Promise<void>;
  onOpenReferrals?: () => void;
  onOpenVaccines?: () => void;
  onCloseAdd: () => void;
  onCreate: (data: NewMotherInput) => Promise<boolean>;
  onSendWaInvite: (phone: string) => Promise<boolean>;
  onFetchWaDraft: (phone: string) => Promise<any>;
}

/** Modal detail balita & tambah data ibu pada monitor ibu. */
export default function IbuMonitorModals(props: Props) {
  return (
    <>
      <Show when={props.detail}>
        {(c) => (
          <ChildDetailModal
            child={c()}
            puskesmasName={props.puskesmasName}
            busyRef={props.busyRef}
            onClose={props.onCloseDetail}
            onCreateReferral={props.onCreateReferral}
            onSaveMotherPhone={props.onSaveMotherPhone}
            onSaveProfile={props.onSaveProfile}
            onSendRegisterInvite={props.onSendRegisterInvite}
            onDecideRegisterUpdate={props.onDecideRegisterUpdate}
            onOpenReferrals={
              props.onOpenReferrals
                ? () => {
                    props.onCloseDetail();
                    props.onOpenReferrals?.();
                  }
                : undefined
            }
            onOpenVaccines={
              props.onOpenVaccines
                ? () => {
                    props.onCloseDetail();
                    props.onOpenVaccines?.();
                  }
                : undefined
            }
          />
        )}
      </Show>

      <Show when={props.showAdd}>
        <AddMotherModal
          busyRef={props.busyRef}
          onClose={props.onCloseAdd}
          onCreate={props.onCreate}
          onSendWaInvite={props.onSendWaInvite}
          onFetchWaDraft={props.onFetchWaDraft}
        />
      </Show>
    </>
  );
}
