export function groupDigits(value: string) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : grouped + "." + fraction;
}

export function numericDraft(value: string, scale: number, signed: boolean) {
  const raw = value.replaceAll(",", "");
  const sign = signed ? "-?" : "";
  const fraction = scale ? `(?:\\.\\d{0,${scale}})?` : "";
  return new RegExp(`^${sign}\\d*${fraction}$`).test(raw) ? raw : null;
}
