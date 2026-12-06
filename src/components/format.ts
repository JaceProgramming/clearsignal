export const fmtN = (n: number) => n.toLocaleString("en-US");
export const hhmmss = (iso: string) => iso.slice(11, 19);
export const ms = (n: number) => (n < 1 ? "<1" : n < 10 ? n.toFixed(1) : n.toFixed(0));
export const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? "$" + n.toFixed(4) : "$" + n.toFixed(2));
export const ktok = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
export const wallClock = (t: number | string) => new Date(t).toTimeString().slice(0, 8);
