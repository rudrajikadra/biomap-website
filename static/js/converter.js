// Standard conventional ↔ SI conversion factors. SI = conventional × f (HbA1c is affine, handled below).
const MARKERS = [
  ["Glucose", "mg/dL", "mmol/L", 0.0555],
  ["Total cholesterol", "mg/dL", "mmol/L", 0.02586],
  ["LDL cholesterol", "mg/dL", "mmol/L", 0.02586],
  ["HDL cholesterol", "mg/dL", "mmol/L", 0.02586],
  ["Non-HDL cholesterol", "mg/dL", "mmol/L", 0.02586],
  ["Triglycerides", "mg/dL", "mmol/L", 0.01129],
  ["HbA1c", "%", "mmol/mol", "hba1c"],
  ["Creatinine", "mg/dL", "µmol/L", 88.4],
  ["Urea (from BUN)", "mg/dL", "mmol/L", 0.357, "Converts blood urea nitrogen (BUN) in mg/dL to urea in mmol/L, the way most non-US labs report it."],
  ["Uric acid", "mg/dL", "µmol/L", 59.48],
  ["Vitamin D (25-hydroxy)", "ng/mL", "nmol/L", 2.496],
  ["Vitamin B12", "pg/mL", "pmol/L", 0.7378],
  ["Folate", "ng/mL", "nmol/L", 2.266],
  ["Ferritin", "ng/mL", "µg/L", 1, "Ferritin in ng/mL and µg/L is the same number: only the label differs."],
  ["Iron (serum)", "µg/dL", "µmol/L", 0.1791],
  ["Calcium", "mg/dL", "mmol/L", 0.2495],
  ["Magnesium", "mg/dL", "mmol/L", 0.4114],
  ["Bilirubin", "mg/dL", "µmol/L", 17.1],
  ["Hemoglobin", "g/dL", "g/L", 10],
  ["Albumin", "g/dL", "g/L", 10],
  ["Free T4", "ng/dL", "pmol/L", 12.87],
  ["TSH", "mIU/L", "µIU/mL", 1, "TSH in mIU/L and µIU/mL is the same number: only the label differs."],
  ["CRP", "mg/dL", "mg/L", 10],
  ["Testosterone", "ng/dL", "nmol/L", 0.0347],
];
const $ = (id) => document.getElementById(id);
const sel = $("cv-marker"), a = $("cv-a"), b = $("cv-b");
MARKERS.forEach((m, i) => sel.add(new Option(m[0], i)));
const params = new URLSearchParams(location.search);
const pre = MARKERS.findIndex((m) => m[0].toLowerCase().startsWith((params.get("m") || "").toLowerCase()));
if (params.get("m") && pre >= 0) sel.value = pre;

function fmt(x) {
  if (!isFinite(x)) return "";
  const p = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2;
  return (+x.toFixed(p)).toString();
}
function toSI(m, v) { return m[3] === "hba1c" ? (v - 2.15) * 10.929 : v * m[3]; }
function toConv(m, v) { return m[3] === "hba1c" ? v / 10.929 + 2.15 : v / m[3]; }
function setLabels() {
  const m = MARKERS[sel.value];
  $("cv-a-unit").textContent = m[1]; $("cv-b-unit").textContent = m[2];
  $("cv-a-label").textContent = m[3] === "hba1c" ? "NGSP (%)" : "Conventional";
  $("cv-b-label").textContent = m[3] === "hba1c" ? "IFCC (mmol/mol)" : "SI";
  $("cv-note").textContent = m[4] || (m[3] === "hba1c"
    ? "HbA1c uses a formula rather than a single factor: mmol/mol = (% − 2.15) × 10.929."
    : `1 ${m[1]} × ${m[3]} = ${m[2]}`);
}
sel.addEventListener("change", () => { setLabels(); a.value && (b.value = fmt(toSI(MARKERS[sel.value], +a.value))); });
a.addEventListener("input", () => { b.value = a.value === "" ? "" : fmt(toSI(MARKERS[sel.value], +a.value)); });
b.addEventListener("input", () => { a.value = b.value === "" ? "" : fmt(toConv(MARKERS[sel.value], +b.value)); });
$("cv-swap").addEventListener("click", () => { (document.activeElement === a ? b : a).focus(); });
setLabels();
