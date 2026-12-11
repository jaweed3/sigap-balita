/** Ikon berukuran fleksibel per tool agen & per kode pindaian (flow Pindaian Agen + chip alasan). */
import { IconAgent, IconVaccine } from "./navIcons";

const svgProps = (size = 18) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": 1.8,
  "stroke-linecap": "round" as const,
  "stroke-linejoin": "round" as const,
  "aria-hidden": true as const,
});

export function IconBot(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M5 11a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Zm14 0a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Z" />
      <rect x="6" y="8" width="12" height="10" rx="3" />
      <path d="M12 8V4M12 4h3" />
      <circle cx="9.5" cy="13" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="13" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconDatabase(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <ellipse cx="12" cy="5.5" rx="8" ry="3" />
      <path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </svg>
  );
}

export function IconClipboard(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <rect x="5" y="4" width="14" height="18" rx="2" />
      <path d="M9 4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M8.5 11h7M8.5 15h4" />
    </svg>
  );
}

export function IconCalc(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8.5 7h7" />
      <circle cx="8.5" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="16" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="16" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="16" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconSearch(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.8-4.8" />
    </svg>
  );
}

export function IconNoteSearch(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M6 2h8l4 4v16H6z" />
      <path d="M14 2v4h4" />
      <circle cx="11" cy="13" r="3" />
      <path d="m13.5 15.5 2.5 2.5" />
    </svg>
  );
}

export function IconBook(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M12 6c-1.5-1.8-4-2.5-8-2.5v16c4 0 6.5.7 8 2.5 1.5-1.8 4-2.5 8-2.5v-16c-4 0-6.5.7-8 2.5Z" />
      <path d="M12 6v16" />
    </svg>
  );
}

export function IconMapPin(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.8" />
    </svg>
  );
}

export function IconUsers(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1" />
      <circle cx="17.5" cy="9.5" r="2.5" />
      <path d="M16.5 14.5a4 4 0 0 1 4.5 4v1.5" />
    </svg>
  );
}

export function IconListOrdered(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M10 6h11M10 12h11M10 18h11" />
      <path d="M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}

export function IconShieldCheck(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5Z" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </svg>
  );
}

export function IconCalendarOff(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="m9.5 13.5 5 5m0-5-5 5" />
    </svg>
  );
}

export function IconCalendar(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <circle cx="8" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="16" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconTrendDown(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M3 5v14h18" />
      <path d="m7 9 4 5 3-3 5 6" />
      <path d="M19 12v5h-5" />
    </svg>
  );
}

export function IconAlertTriangle(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <path d="M12 3 2.5 20h19Z" />
      <path d="M12 9.5v5" />
      <circle cx="12" cy="17.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconBaby(props?: { size?: number }) {
  return (
    <svg {...svgProps(props?.size)}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 5c0-1.5 1-2.5 2.5-2.5" />
      <circle cx="9" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <path d="M9.5 16a3 3 0 0 0 5 0" />
    </svg>
  );
}

/** Ikon per nama tool agen — dipakai node flow Pindaian Agen. */
export function ToolIcon(props: { name: string; size?: number }) {
  switch (props.name) {
    case "import_source_exports":
      return <IconDatabase size={props.size} />;
    case "get_register_overview":
      return <IconClipboard size={props.size} />;
    case "compute_skdn":
    case "compute_skn":
      return <IconCalc size={props.size} />;
    case "scan_missing_services":
      return <IconSearch size={props.size} />;
    case "get_child_history":
      return <IconNoteSearch size={props.size} />;
    case "get_coverage_by_rt":
      return <IconMapPin size={props.size} />;
    case "get_kader_workload":
      return <IconUsers size={props.size} />;
    case "draft_household_brief":
      return <IconBook size={props.size} />;
    case "build_home_visit_queue":
      return <IconListOrdered size={props.size} />;
    case "request_midwife_approval":
      return <IconShieldCheck size={props.size} />;
    case "llm_orchestration":
      return <IconBot size={props.size} />;
    default:
      return <IconAgent size={props.size} />;
  }
}

/** Ikon per kode alasan pindaian — dipakai chip alasan di daftar tugas. */
export function FlagIcon(props: { code: string; size?: number }) {
  switch (props.code) {
    case "ABSENT_CURRENT":
      return <IconCalendarOff size={props.size} />;
    case "ABSENT_STREAK":
      return <IconCalendar size={props.size} />;
    case "WEIGHT_NOT_UP":
      return <IconTrendDown size={props.size} />;
    case "IMMUNIZATION_MISSED":
      return <IconVaccine size={props.size} />;
    case "SOURCE_MARKER_BGM":
      return <IconAlertTriangle size={props.size} />;
    case "AGE_UNDER_12MO":
      return <IconBaby size={props.size} />;
    default:
      return <IconAlertTriangle size={props.size} />;
  }
}
