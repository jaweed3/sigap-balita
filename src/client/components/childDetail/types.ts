/** Input edit profil penuh dari bidan (divalidasi ulang di server). */
export interface ChildProfileInput {
  mother_name: string;
  mother_phone: string;
  child_name: string;
  date_of_birth: string;
  sex: "L" | "P";
  rt_rw: string;
  dasawisma: string | null;
  health_history: string | null;
  allergies: string | null;
  blood_type: string | null;
}

export interface ChildDetailModalProps {
  child: any;
  puskesmasName?: string | null;
  busyRef: boolean;
  onClose: () => void;
  onCreateReferral: (child: any, reason: string) => void;
  onSaveMotherPhone?: (child: any, phone: string) => void;
  onSaveProfile?: (child: any, input: ChildProfileInput) => Promise<boolean>;
  onSendRegisterInvite?: (child: any) => void;
  onDecideRegisterUpdate?: (child: any, decision: "APPROVE" | "REJECT") => void;
  onOpenReferrals?: () => void;
  onOpenVaccines?: () => void;
}
