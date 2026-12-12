export interface NewMotherInput {
  mother_name: string;
  mother_phone: string;
  child_name: string;
  date_of_birth: string;
  sex: "L" | "P";
  rt_rw: string;
  source: "manual" | "whatsapp";
  health_history?: string | null;
  allergies?: string | null;
  blood_type?: string | null;
}

export interface WaRegisterDraft {
  motherName: string | null;
  childName: string | null;
  dateOfBirth: string | null;
  sex: "L" | "P" | null;
  rtRw: string | null;
  ageText: string | null;
}

export interface WaDraftResult {
  status: string;
  draft: WaRegisterDraft | null;
}
