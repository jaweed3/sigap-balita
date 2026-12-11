import type { JSX } from "solid-js";
import type { Role } from "../../../../shared/types";

/** Satu slide di dalam lane sebuah topik panduan (tidak terhubung ke topik lain). */
export interface HelpSlide {
  heading: string;
  Body: (props: { role: Role }) => JSX.Element;
}

/** Judul seksi di dalam satu halaman topik panduan. */
export function Section(props: { title: string; children: JSX.Element }) {
  return (
    <>
      <h3 class="help-h">{props.title}</h3>
      {props.children}
    </>
  );
}

/** Kotak catatan kecil di bawah penjelasan utama satu topik. */
export function Note(props: { children: JSX.Element }) {
  return <div class="help-note small">{props.children}</div>;
}
