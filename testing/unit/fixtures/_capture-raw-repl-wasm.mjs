import { pathToFileURL } from "url";
import path from "path";
const modPath = path.resolve(process.argv[2]);
const { loadMicroPython } = await import(pathToFileURL(modPath).href);
let out = [];
const mp = await loadMicroPython({ linebuffer: false, stdout: (d) => out.push(typeof d === "string" ? Buffer.from(d, "latin1") : Buffer.from(d)) });
const steps = [];
function send(label, s) {
  out = [];
  for (const ch of Buffer.from(s, "utf8")) mp.replProcessChar(ch);
  steps.push({ label, sent: s, got: Buffer.concat(out).toString("utf8") }); console.error("STEP", label, JSON.stringify(Buffer.concat(out).toString("utf8")));
}
console.error("loaded"); mp.replInit(); console.error("init", JSON.stringify(Buffer.concat(out).toString("utf8")));
steps.push({ label: "init", sent: "", got: Buffer.concat(out).toString("utf8") });
send("ctrl-c x2", "\r\x03\x03");
send("ctrl-a", "\r\x01");
send("exec ok", "print('hello')\nprint(1+1)\x04");
send("exec stderr", "print('before')\nraise OSError(19)\x04");
send("exec syntax", "x = (1,\x04");
send("exec name", "print(nope)\x04");
send("exec b64", "import binascii\nprint(binascii.a2b_base64(b'wrDOqQ=='))\x04");
send("ctrl-b", "\x02");
send("ctrl-a again", "\x01");

process.stdout.write(JSON.stringify(steps, null, 1));
